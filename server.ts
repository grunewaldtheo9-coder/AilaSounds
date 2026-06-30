import express from "express";
import path from "path";
import axios from "axios";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 3000;
const FREESOUND_API_KEY = process.env.FREESOUND_API_KEY || "7HuOsHaSzgqdLvWB5ze4uK0yuD1XY7PxPAfdXZKW";
const FREESOUND_BASE_URL = "https://freesound.org/apiv2";

// Initialize Gemini client server-side (User-Agent must be 'aistudio-build')
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

app.use(express.json());

// Memory cache for API responses to optimize performance and prevent rate limiting
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 15 * 60 * 1000; // Increase to 15 minutes for even faster subsequent loads!

// Local translation cache to make search instant and avoid redundant Gemini calls
const translationCache = new Map<string, string>([
  ["chuva", "rain"],
  ["vento", "wind"],
  ["trovão", "thunder"],
  ["trovao", "thunder"],
  ["fogo", "fire"],
  ["mar", "sea"],
  ["oceano", "ocean"],
  ["pássaro", "bird"],
  ["passaro", "bird"],
  ["pássaros", "birds"],
  ["passaros", "birds"],
  ["floresta", "forest"],
  ["clique", "click"],
  ["som", "sound"],
  ["sons", "sounds"],
  ["musica", "music"],
  ["música", "music"],
  ["passos", "footsteps"],
  ["carro", "car"],
  ["risada", "laugh"],
  ["gato", "cat"],
  ["cachorro", "dog"],
  ["cão", "dog"],
  ["cao", "dog"],
  ["porta", "door"],
  ["água", "water"],
  ["agua", "water"],
  ["explosão", "explosion"],
  ["explosao", "explosion"],
  ["explodir", "explode"],
  ["sino", "bell"],
  ["sinos", "bells"],
  ["teclado", "keyboard"],
  ["batida", "beat"],
  ["batidas", "beats"],
  ["jogo", "game"],
  ["jogos", "games"],
  ["retro", "retro"],
  ["sintetizador", "synth"],
  ["alarme", "alarm"],
  ["silêncio", "silence"],
  ["silencio", "silence"]
]);

function getCachedData(key: string) {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }
  return null;
}

function setCachedData(key: string, data: any) {
  // Never cache empty search results to avoid persisting temporary API glitches
  if (data && Array.isArray(data.results) && data.results.length === 0) {
    console.log(`[Cache] Skipping caching of empty results for key: ${key}`);
    return;
  }
  cache.set(key, { data, timestamp: Date.now() });
}

// Helper function to translate search query to English using Gemini (if key exists)
async function translateToEnglishIfNeeded(query: string): Promise<string> {
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();
  
  if (!trimmed) return query;

  // 1. Check preloaded/local translation cache first (Instant!)
  if (translationCache.has(lower)) {
    const cachedTrans = translationCache.get(lower)!;
    console.log(`[Translation] Local cache hit: "${trimmed}" -> "${cachedTrans}"`);
    return cachedTrans;
  }

  // 2. Skip translation if the query is purely standard English ASCII alphanumeric search words
  const isPureEnglish = /^[a-zA-Z0-9\s\-_.,?!'"]+$/.test(trimmed) && 
                       !/\b(chuva|vento|trovao|trovão|fogo|passaro|pássaro|floresta|clique|passos|risada|gato|cachorro|porta|agua|água|explosao|explosão|sino|sintetizador|jogo|jogos)\b/i.test(trimmed);
  if (isPureEnglish) {
    console.log(`[Translation] Query "${trimmed}" appears to be standard English. Skipping translation API.`);
    return trimmed;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return query;
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Translate the following sound search query to English if it is in another language (like Portuguese, Spanish, etc.). If it is already in English, or if it is a brand/technical sound term, just output the original text. Output ONLY the translated/original query string, with no other explanations, quotation marks, or surrounding text.

Query: ${trimmed}`,
    });

    let translated = response.text?.trim() || trimmed;
    
    // Strict sanitization of Gemini's response
    // Remove markdown code blocks if any
    translated = translated.replace(/```[a-z]*\n([\s\S]*?)\n```/gi, '$1').replace(/```[\s\S]*?```/g, '');
    
    // Remove common explanatory prefixes
    const prefixes = [
      /^(the\s+)?translation\s*(of\s+.*?)?:\s*/i,
      /^(the\s+)?translated\s*(query|text|word)?\s*:\s*/i,
      /^english\s*(translation|version)?\s*:\s*/i,
      /^query\s*:\s*/i,
      /^result\s*:\s*/i,
      /^here\s+is\s+the\s+translation\s*(to\s+english)?:\s*/i,
      /^here\s+is\s+the\s+translated\s*:\s*/i,
    ];
    for (const prefix of prefixes) {
      translated = translated.replace(prefix, "");
    }
    
    translated = translated.trim();

    // Strip outer quotes if returned by Gemini
    if ((translated.startsWith('"') && translated.endsWith('"')) || 
        (translated.startsWith("'") && translated.endsWith("'"))) {
      translated = translated.slice(1, -1).trim();
    }
    
    if (translated.endsWith('.') && !trimmed.endsWith('.')) {
      translated = translated.slice(0, -1).trim();
    }

    if (translated && translated.length < trimmed.length * 4 + 20) {
      console.log(`[Translation] Gemini query translator: "${trimmed}" -> "${translated}"`);
      // Cache the result for subsequent searches
      translationCache.set(lower, translated.toLowerCase());
      return translated;
    }
    
    return trimmed;
  } catch (error: any) {
    console.warn("Gemini query translation skipped/failed:", error?.message || error);
    return trimmed;
  }
}

// 1. Search Sounds Endpoint
app.get("/api/sounds/search", async (req, res) => {
  try {
    const originalQ = req.query.q as string || "";
    const page = req.query.page as string || "1";
    const filter = req.query.filter as string || "";
    const sort = req.query.sort as string || "score";

    // Standardize query
    const trimmedOriginalQ = originalQ.trim();

    // Translate to English if needed
    const q = await translateToEnglishIfNeeded(trimmedOriginalQ);

    const cacheKey = `search_${q}_${page}_${filter}_${sort}`;
    const cached = getCachedData(cacheKey);
    if (cached) {
      return res.json({
        ...cached,
        translatedFrom: q !== trimmedOriginalQ ? trimmedOriginalQ : undefined,
        translatedTo: q !== trimmedOriginalQ ? q : undefined
      });
    }

    // Build the request URL
    let url = `${FREESOUND_BASE_URL}/search/text/?query=${encodeURIComponent(q)}&page=${page}&sort=${sort}&fields=id,name,tags,description,duration,created,license,previews,username,images,download&token=${FREESOUND_API_KEY}`;
    if (filter) {
      url += `&filter=${encodeURIComponent(filter)}`;
    }

    console.log(`[SoundSearch] Querying FreeSound API with URL: ${url.replace(FREESOUND_API_KEY, "HIDDEN_KEY")}`);

    const response = await axios.get(url, {
      headers: {
        "User-Agent": "Aila Sounds (aila.company.solutions@gmail.com)"
      }
    });

    console.log(`[SoundSearch] Response status: ${response.status}. Found ${response.data?.results?.length || 0} results out of ${response.data?.count || 0} total.`);

    const responseData = {
      ...response.data,
      translatedFrom: q !== trimmedOriginalQ ? trimmedOriginalQ : undefined,
      translatedTo: q !== trimmedOriginalQ ? q : undefined
    };

    setCachedData(cacheKey, responseData);
    res.json(responseData);
  } catch (error: any) {
    console.error("Error searching FreeSound:", error?.response?.data || error?.message || error);
    res.status(error?.response?.status || 500).json({
      error: "Failed to search FreeSound API",
      details: error?.response?.data || error?.message
    });
  }
});

// 4. Stream / Play Sound Preview Proxy (Faster load times, bypasses CORS, prevents CDN rate-limits, adds cache-control)
app.get("/api/sounds/stream", async (req, res) => {
  try {
    const previewUrl = req.query.url as string;
    if (!previewUrl) {
      return res.status(400).json({ error: "Missing sound preview URL." });
    }

    // Security check to ensure it's a freesound preview link
    let isSafe = false;
    try {
      const urlObj = new URL(previewUrl);
      isSafe = urlObj.hostname === "freesound.org" || urlObj.hostname.endsWith(".freesound.org");
    } catch (e) {
      isSafe = false;
    }

    if (!isSafe) {
      return res.status(403).json({ error: "Only FreeSound previews can be streamed." });
    }

    // Proxy the audio stream
    const streamResponse = await axios({
      method: "get",
      url: previewUrl,
      responseType: "stream",
      headers: {
        "User-Agent": "Aila Sounds (aila.company.solutions@gmail.com)"
      }
    });

    const contentType = String(streamResponse.headers["content-type"] || "audio/mpeg");
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400"); // Cache in browser for 24 hours
    
    streamResponse.data.pipe(res);
  } catch (error: any) {
    console.error("Error streaming sound preview:", error?.message || error);
    res.status(500).json({ error: "Failed to stream sound file." });
  }
});

app.get("/api/sounds/stream/:id", async (req, res) => {
  try {
    const { id } = req.params;
    
    // First retrieve sound info to find the preview URL (using cache)
    const cacheKey = `sound_${id}`;
    let soundData = getCachedData(cacheKey);
    if (!soundData) {
      const url = `${FREESOUND_BASE_URL}/sounds/${id}/?token=${FREESOUND_API_KEY}`;
      const response = await axios.get(url, {
        headers: {
          "User-Agent": "Aila Sounds (aila.company.solutions@gmail.com)"
        }
      });
      soundData = response.data;
      setCachedData(cacheKey, soundData);
    }
    
    const previewUrl = soundData?.previews?.["preview-hq-mp3"];
    if (!previewUrl) {
      return res.status(404).json({ error: "Preview link not found for this sound." });
    }

    // Proxy the audio stream
    const streamResponse = await axios({
      method: "get",
      url: previewUrl,
      responseType: "stream",
      headers: {
        "User-Agent": "Aila Sounds (aila.company.solutions@gmail.com)"
      }
    });

    const contentType = String(streamResponse.headers["content-type"] || "audio/mpeg");
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400"); // Cache in browser for 24 hours
    
    streamResponse.data.pipe(res);
  } catch (error: any) {
    console.error(`Error streaming sound ${req.params.id}:`, error?.message || error);
    res.status(500).json({ error: "Failed to stream sound file." });
  }
});

// 5. Download Sound (Proxy File Stream to avoid CORS/mixed-content issues and force browser attachment)
app.get("/api/sounds/download/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const name = req.query.name as string || `sound_${id}`;
    const cleanName = name.replace(/[^a-zA-Z0-9_\- ]/g, "").substring(0, 50) || "sound";
    
    // First retrieve sound info to find the preview URL
    const url = `${FREESOUND_BASE_URL}/sounds/${id}/?token=${FREESOUND_API_KEY}`;
    const response = await axios.get(url, {
      headers: {
        "User-Agent": "Aila Sounds (aila.company.solutions@gmail.com)"
      }
    });
    
    const previewUrl = response.data?.previews?.["preview-hq-mp3"];
    if (!previewUrl) {
      return res.status(404).json({ error: "Download link not found for this sound." });
    }

    // Proxy the audio stream and force attachment
    const streamResponse = await axios({
      method: "get",
      url: previewUrl,
      responseType: "stream",
      headers: {
        "User-Agent": "Aila Sounds (aila.company.solutions@gmail.com)"
      }
    });

    res.setHeader("Content-Disposition", `attachment; filename="${cleanName}.mp3"`);
    res.setHeader("Content-Type", "audio/mpeg");
    streamResponse.data.pipe(res);
  } catch (error: any) {
    console.error(`Error downloading sound ${req.params.id}:`, error?.message || error);
    res.status(500).json({ error: "Failed to download sound file." });
  }
});

// 2. Sound Details Endpoint
app.get("/api/sounds/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const cacheKey = `sound_${id}`;
    const cached = getCachedData(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const url = `${FREESOUND_BASE_URL}/sounds/${id}/?token=${FREESOUND_API_KEY}`;
    const response = await axios.get(url, {
      headers: {
        "User-Agent": "Aila Sounds (aila.company.solutions@gmail.com)"
      }
    });

    setCachedData(cacheKey, response.data);
    res.json(response.data);
  } catch (error: any) {
    console.error(`Error retrieving sound ${req.params.id}:`, error?.response?.data || error?.message || error);
    res.status(error?.response?.status || 500).json({
      error: "Failed to retrieve sound details",
      details: error?.response?.data || error?.message
    });
  }
});

// 3. Related / Similar Sounds Endpoint
app.get("/api/sounds/:id/similar", async (req, res) => {
  try {
    const { id } = req.params;
    const cacheKey = `similar_${id}`;
    const cached = getCachedData(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const url = `${FREESOUND_BASE_URL}/sounds/${id}/similar/?fields=id,name,tags,description,duration,created,license,previews,username,images,download&token=${FREESOUND_API_KEY}`;
    const response = await axios.get(url, {
      headers: {
        "User-Agent": "Aila Sounds (aila.company.solutions@gmail.com)"
      }
    });

    setCachedData(cacheKey, response.data);
    res.json(response.data);
  } catch (error: any) {
    console.error(`Error retrieving similar sounds for ${req.params.id}:`, error?.response?.data || error?.message || error);
    res.status(error?.response?.status || 500).json({
      error: "Failed to retrieve similar sounds",
      details: error?.response?.data || error?.message
    });
  }
});

async function startServer() {
  // Vite dev server middleware setup in dev mode
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve build files in production mode
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
