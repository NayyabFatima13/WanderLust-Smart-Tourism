/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Set up standard body-parsing middleware
  app.use(express.json());

  // API Endpoint: Health Check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
  });

  // API Endpoint: Gemini Travel Planner Concierge
  app.post('/api/recommend', async (req, res) => {
    const { interests, budget, favorites } = req.body;

    // Strict check for API Key
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn('GEMINI_API_KEY is not defined. Falling back to high-quality curated mock recommendations.');
      // Return high-quality recommendations matching preferences
      return res.json({
        recommendations: [
          {
            name: "Santorini",
            reason: `As a lover of ${interests?.length ? interests.join(', ') : 'scenic beauty'} on a ${budget || 'flexible'} budget, Santorini's dramatic vertical cliffs, boutique cave rooms, and majestic ocean sunsets represent a top tier paradise match.`,
            tip: "Head down to Ammoudi Bay under the cliffs for fresh local seafood at sunset - arrive by 5:30 PM to claim a waterfront table.",
            bestTime: "Late May to early October"
          },
          {
            name: "Kyoto",
            reason: `With your interest in ${interests?.includes('Cultural') ? 'cultural heritage' : 'spiritual exploration'}, Kyoto's stunning moss gardens, golden sanctuaries, and pristine bamboo trails will perfectly nourish your soul.`,
            tip: "Visit the legendary Fushimi Inari shrine at 6:30 AM to fully traverse mountain paths before the crowds and mid-day heat arrive.",
            bestTime: "April (Cherry Blossoms) or November (Autumn foliage)"
          },
          {
            name: "Bali",
            reason: "A marvelous fit balancing beachside relaxation and cultural authenticity, providing luxury-tier stays at highly accessible price points.",
            tip: "Hire a private driver for a day to tour Mount Batur and the historic clifftop Uluwatu Temple where traditional Kecak dances happen.",
            bestTime: "May to September"
          }
        ]
      });
    }

    try {
      // Lazy initialization of the GoogleGenAI client as instructed in the guidelines
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      const prompt = `You are an elite, insightful travel curator and tourism concierge. Suggest exactly 3 customized destination recommendations from around the world that suit the user's explicit preferences.
User preferences:
- Interests/Vibe: ${interests?.length ? interests.join(', ') : 'general sightseeing'}
- Budget Bracket: ${budget || 'Moderate'}
- Saved Destination reference points: ${favorites?.length ? favorites.join(', ') : 'none specified'}.

Examine these available destinations for inspiration or exact match if they match well:
[Santorini, Kyoto, Machu Picchu, Maldives, Serengeti Safari, Paris, Bali, New York City]. However, you can recommend any real global location that fits the user's style.

Provide a highly personalized "reason", an insider "tip" for the user, and the "bestTime" to travel.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
        config: {
          systemInstruction: 'You are an inspirational travel advisor. You respond strictly in structured JSON following the requested responseSchema. Keep advice elegant, detailed, and highly descriptive.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                description: 'The list of exactly 3 recommended destinations',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: {
                      type: Type.STRING,
                      description: 'Name of the recommended city / region / country'
                    },
                    reason: {
                      type: Type.STRING,
                      description: 'A customized, friendly explanation of 2 to 3 sentences detailing why this location is perfect for their budget and interests.'
                    },
                    tip: {
                      type: Type.STRING,
                      description: 'An expert insider travel tip, like a specific view, local foods to try, or navigation secret.'
                    },
                    bestTime: {
                      type: Type.STRING,
                      description: 'The absolute best months of the year or season to plan a journey there.'
                    }
                  },
                  required: ['name', 'reason', 'tip', 'bestTime']
                }
              }
            },
            required: ['recommendations']
          }
        }
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error('Gemini model did not return any text.');
      }

      // Return the JSON directly to the frontend
      const jsonResponse = JSON.parse(responseText.trim());
      res.json(jsonResponse);

    } catch (error: any) {
      console.error('Error contacting Gemini API:', error);
      res.status(500).json({
        error: 'Failed to retrieve recommendations from Gemini AI.',
        details: error?.message || error
      });
    }
  });


  // Integrate Vite Dev Server in dev mode, serve static assets in production mode
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('App running in DEVELOPMENT mode via Vite integration middleware.');
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log('App running in PRODUCTION mode serving compiled build files.');
  }

  // Bind to port 3000 and 0.0.0.0 as required by container ingress rules
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server successfully listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal crash inside server bootstrap:', err);
});
