import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { INDIA_CONSTITUTION_ARTICLES } from './src/data/constitutionIndia.ts';
import { US_CONSTITUTION_ARTICLES } from './src/data/constitutionUS.ts';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client lazily or safely
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

// Helper maps for catalog validation
const indiaCatalogMap = new Map(INDIA_CONSTITUTION_ARTICLES.map(a => [a.id, a]));
const usCatalogMap = new Map(US_CONSTITUTION_ARTICLES.map(a => [a.id, a]));

// Language map for backend prompt formatting
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  mr: 'Marathi (मराठी)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  bn: 'Bengali (বাংলা)',
  gu: 'Gujarati (ગુજરાતી)',
  kn: 'Kannada (ಕನ್ನಡ)',
  pa: 'Punjabi (ਪੰਜਾਬੀ)',
  ml: 'Malayalam (മലയാളം)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
  de: 'German (Deutsch)',
  zh: 'Chinese (中文)',
  ar: 'Arabic (العربية)'
};

// Heuristic fallback for civic assistant when API key is missing or offline
function getHeuristicCivicFallback(situation: string, country: 'IN' | 'US', state?: string, language: string = 'en') {
  const lower = situation.toLowerCase();
  const catalog = country === 'IN' ? INDIA_CONSTITUTION_ARTICLES : US_CONSTITUTION_ARTICLES;
  
  let matchingIds: string[] = [];

  if (country === 'IN') {
    if (lower.includes('police') || lower.includes('stop') || lower.includes('arrest') || lower.includes('fir') || lower.includes('detain')) {
      matchingIds = ['IN-ART-21', 'IN-ART-22', 'IN-ART-20'];
    } else if (lower.includes('wage') || lower.includes('salary') || lower.includes('boss') || lower.includes('job') || lower.includes('labor') || lower.includes('work')) {
      matchingIds = ['IN-ART-21', 'IN-ART-23', 'IN-ART-14'];
    } else if (lower.includes('landlord') || lower.includes('rent') || lower.includes('flat') || lower.includes('evict') || lower.includes('house')) {
      matchingIds = ['IN-ART-21', 'IN-ART-300A', 'IN-ART-14'];
    } else if (lower.includes('speak') || lower.includes('post') || lower.includes('protest') || lower.includes('rally') || lower.includes('march')) {
      matchingIds = ['IN-ART-19-1-A', 'IN-ART-19-1-B', 'IN-ART-21'];
    } else if (lower.includes('school') || lower.includes('student') || lower.includes('college') || lower.includes('education')) {
      matchingIds = ['IN-ART-21A', 'IN-ART-14', 'IN-ART-15'];
    } else if (lower.includes('rti') || lower.includes('record') || lower.includes('delay') || lower.includes('bribe') || lower.includes('office')) {
      matchingIds = ['IN-ART-19-1-A', 'IN-ART-14', 'IN-ART-226'];
    } else {
      matchingIds = ['IN-ART-14', 'IN-ART-21', 'IN-ART-32'];
    }
  } else {
    // US
    if (lower.includes('police') || lower.includes('stop') || lower.includes('search') || lower.includes('car') || lower.includes('trunk') || lower.includes('frisk')) {
      matchingIds = ['US-AMD-4-SEARCH', 'US-AMD-5-SILENCE', 'US-AMD-14-DUEPROCESS'];
    } else if (lower.includes('silent') || lower.includes('interrogat') || lower.includes('precinct') || lower.includes('lawyer') || lower.includes('counsel')) {
      matchingIds = ['US-AMD-5-SILENCE', 'US-AMD-6-COUNSEL', 'US-AMD-14-DUEPROCESS'];
    } else if (lower.includes('wage') || lower.includes('overtime') || lower.includes('salary') || lower.includes('boss') || lower.includes('work')) {
      matchingIds = ['US-AMD-14-DUEPROCESS', 'US-AMD-14-EQUAL'];
    } else if (lower.includes('protest') || lower.includes('speech') || lower.includes('post') || lower.includes('sign') || lower.includes('demonstrat')) {
      matchingIds = ['US-AMD-1-SPEECH', 'US-AMD-1-ASSEMBLY', 'US-AMD-14-EQUAL'];
    } else if (lower.includes('landlord') || lower.includes('rent') || lower.includes('evict') || lower.includes('apartment')) {
      matchingIds = ['US-AMD-14-DUEPROCESS', 'US-AMD-4-SEARCH', 'US-AMD-5-DUEPROCESS'];
    } else {
      matchingIds = ['US-AMD-4-SEARCH', 'US-AMD-14-EQUAL', 'US-AMD-14-DUEPROCESS'];
    }
  }

  const validArticles = matchingIds.map(id => (country === 'IN' ? indiaCatalogMap.get(id)! : usCatalogMap.get(id)!)).filter(Boolean);

  const isHindi = language === 'hi';
  const isMarathi = language === 'mr';
  const isSpanish = language === 'es';

  let summary = `In this situation in ${state || 'your jurisdiction'}, your constitutional protections guarantee dignity, fair procedural due process, and freedom from arbitrary actions by authorities or contracting parties.`;
  let disclaimer = 'This information is for educational and civic awareness purposes only and does not constitute formal legal advice.';
  let actions = [
    'Remain calm, composed, and courteous; avoid escalating physical or verbal tension.',
    'Request formal identification, official statutory reference numbers, or written citations for any directive.',
    'Clearly and politely state your constitutional non-consent or reservation of rights on record.',
    'Document all timestamps, badge numbers, witness names, and copies of notices received.',
    'Consult authorized local legal aid or state grievance mechanisms (e.g. Lokayukta/Civil Rights Bureau) for formal follow-up.'
  ];

  if (isHindi) {
    summary = `${state || 'आपके क्षेत्र'} में इस स्थिति में, आपके संवैधानिक अधिकार आपको सम्मान, निष्पक्ष कानूनी प्रक्रिया और मनमानी कार्रवाई से सुरक्षा प्रदान करते हैं।`;
    disclaimer = 'यह जानकारी केवल नागरिक और शैक्षणिक जागरूकता के उद्देश्य से है और कानूनी सलाह नहीं है।';
    actions = [
      'शांत और संयमित रहें; स्थिति को उत्तेजित न करें।',
      'अधिकारियों से पहचान पत्र और लिखित आधार या धारा की जानकारी मांगें।',
      'विनम्रतापूर्वक अपने संवैधानिक अधिकारों का उल्लेख करें।',
      'समय, स्थान, अधिकारी का नाम या बैच नंबर और गवाहों का विवरण नोट करें।',
      'कानूनी सहायता केंद्र या शिकायत निवारण पोर्टल पर संपर्क करें।'
    ];
  } else if (isMarathi) {
    summary = `${state || 'आपल्या भागात'} या परिस्थितीत, तुमचे घटनात्मक अधिकार तुम्हाला आत्मसन्मान, निष्पक्ष कायदेशीर प्रक्रिया आणि मनमानी कारवाईपासून संरक्षण देतात.`;
    disclaimer = 'ही माहिती केवळ नागरिक आणि शैक्षणिक जनजागृतीसाठी आहे आणि कायदेशीर सल्ला नाही.';
    actions = [
      'शांत आणि संयमित राहा; कोणताही वाद टाळा.',
      'अधिकाऱ्यांकडून ओळखपत्र आणि योग्य कायदेशीर कारण विचारा.',
      'आपल्या घटनात्मक अधिकारांची शांतपणे जाणीव करून द्या.',
      'वेळ, ठिकाण, बॅज क्रमांक आणि साक्षीदारांची नोंद ठेवा.',
      'स्थानिक विधी सेवा प्राधिकरण किंवा तक्रार निवारण केंद्राशी संपर्क साधा.'
    ];
  } else if (isSpanish) {
    summary = `En esta situación en ${state || 'su jurisdicción'}, sus garantías constitucionales aseguran el debido proceso legal y protección contra actos arbitrarios.`;
    disclaimer = 'Esta información tiene fines educativos y de concientización cívica y no constituye asesoramiento legal.';
    actions = [
      'Mantenga la calma y una actitud respetuosa.',
      'Solicite identificación formal y el fundamento legal por escrito.',
      'Indique cortésmente que se reserva sus derechos constitucionales.',
      'Documente fechas, horas, nombres o números de placa.',
      'Consulte con organizaciones locales de asistencia legal.'
    ];
  }

  return {
    plainSummary: summary,
    matchingArticleIds: validArticles.map(a => a.id),
    actionSteps: actions,
    disclaimer,
    validatedArticles: validArticles,
    isFallback: true
  };
}

// 1. Core Civic AI Assistant Endpoint
app.post('/api/civic-assistant', async (req, res) => {
  try {
    const { situation, country, state, language = 'en' } = req.body;
    if (!situation || typeof situation !== 'string' || situation.trim().length === 0) {
      return res.status(400).json({ error: 'Situation description is required.' });
    }

    const selectedCountry: 'IN' | 'US' = country === 'US' ? 'US' : 'IN';
    const catalog = selectedCountry === 'IN' ? INDIA_CONSTITUTION_ARTICLES : US_CONSTITUTION_ARTICLES;
    const catalogMap = selectedCountry === 'IN' ? indiaCatalogMap : usCatalogMap;
    const targetLanguageName = LANGUAGE_NAMES[language] || 'English';

    // Compact catalog representation to pass in prompt
    const catalogDigest = catalog.map(a => ({
      id: a.id,
      title: a.title,
      articleNumber: a.articleNumber,
      category: a.category,
      summary: a.plainSummary,
      whenItApplies: a.whenItApplies
    }));

    const allowedIds = catalog.map(a => a.id);

    const ai = getGeminiClient();
    if (!ai) {
      // Return heuristic fallback
      const fallback = getHeuristicCivicFallback(situation, selectedCountry, state, language);
      return res.json(fallback);
    }

    const systemPrompt = `You are the Civic Learn Assistant, a calm, supportive, and strictly factual civic education advisor for ${selectedCountry === 'IN' ? 'India' : 'the United States'}${state ? ` (State/Region: ${state})` : ''}.
A citizen is describing a real-life situation: "${situation}".

CRITICAL LANGUAGE REQUIREMENT:
- The user's preferred language is ${targetLanguageName} (code: "${language}").
- You MUST write 'plainSummary', 'actionSteps', and 'disclaimer' fluently, naturally, and accurately in ${targetLanguageName}.
- If ${targetLanguageName} is not English, ensure high-quality, dignified vernacular translation while keeping legal terms clear and relatable.

YOUR CONSTITUTIONAL RULES:
1. You are provided with the complete, official constitutional catalog below with their unique IDs.
2. In 'matchingArticleIds', you MUST choose between 1 to 4 article IDs chosen STRICTLY AND ONLY from this specific allowed catalog ID list: ${JSON.stringify(allowedIds)}.
3. NEVER invent, hallucinate, or modify any article ID outside this list.
4. Tone must be calm, supportive, plain-language, strictly objective, and never alarmist.
5. Provide 3 to 5 practical, ordered, constructive action steps.
6. Provide a clear educational disclaimer.

CONSTITUTIONAL CATALOG TO CHOOSE FROM:
${JSON.stringify(catalogDigest, null, 2)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: `Analyze this citizen scenario and map it to constitutional rights in ${targetLanguageName}: "${situation}"`,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            plainSummary: {
              type: Type.STRING,
              description: `A calm, 2-4 sentence plain-language explanation of constitutional rights in ${targetLanguageName}.`
            },
            matchingArticleIds: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING
              },
              description: '1 to 4 article IDs selected ONLY from the provided catalog.'
            },
            actionSteps: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING
              },
              description: `3 to 5 ordered, constructive, non-violent action steps in ${targetLanguageName}.`
            },
            disclaimer: {
              type: Type.STRING,
              description: `A one-sentence not legal advice disclaimer in ${targetLanguageName}.`
            }
          },
          required: ['plainSummary', 'matchingArticleIds', 'actionSteps', 'disclaimer']
        }
      }
    });

    const text = response.text ? response.text.trim() : '';
    if (!text) {
      const fallback = getHeuristicCivicFallback(situation, selectedCountry, state, language);
      return res.json(fallback);
    }

    const parsed = JSON.parse(text);

    // CRITICAL VALIDATION: Filter returned IDs against the actual catalog to eliminate hallucinations
    const rawIds: string[] = Array.isArray(parsed.matchingArticleIds) ? parsed.matchingArticleIds : [];
    let validatedArticles = rawIds
      .map(id => catalogMap.get(id))
      .filter((art): art is typeof catalog[0] => Boolean(art));

    // If for any reason Gemini selected 0 valid IDs, seed with top fallback match
    if (validatedArticles.length === 0) {
      const fallback = getHeuristicCivicFallback(situation, selectedCountry, state, language);
      validatedArticles = fallback.validatedArticles || [];
    }

    const validatedIds = validatedArticles.map(a => a.id);

    return res.json({
      plainSummary: parsed.plainSummary || 'Your situation touches upon foundational constitutional protections.',
      matchingArticleIds: validatedIds,
      actionSteps: Array.isArray(parsed.actionSteps) && parsed.actionSteps.length >= 2 ? parsed.actionSteps : [
        'Stay calm and respectful during the interaction.',
        'Request clear reasons and official documentation.',
        'Document all names, badge numbers, and times.',
        'Seek assistance from authorized legal aid institutions.'
      ],
      disclaimer: parsed.disclaimer || 'This information is for educational and civic awareness purposes only and does not constitute formal legal advice.',
      validatedArticles,
      isFallback: false
    });

  } catch (error) {
    console.error('Error in /api/civic-assistant:', error);
    const { situation, country, state, language } = req.body || {};
    const fallback = getHeuristicCivicFallback(situation || 'civic inquiry', country || 'IN', state, language || 'en');
    return res.json(fallback);
  }
});

// 2. State Insights Mini AI Q&A Endpoint
app.post('/api/state-insights-qa', async (req, res) => {
  try {
    const { country, state, topicCategory, question, language = 'en' } = req.body;
    if (!state || !question || typeof question !== 'string') {
      return res.status(400).json({ error: 'State and question are required.' });
    }

    const selectedCountry: 'IN' | 'US' = country === 'US' ? 'US' : 'IN';
    const targetLanguageName = LANGUAGE_NAMES[language] || 'English';
    const categoryName = topicCategory === 'history'
      ? 'Historical Rulers & Constitutional Foundations'
      : topicCategory === 'leaders'
      ? 'Freedom Fighters, Civic Reformers & Social Champions'
      : 'Local Culture, Civic Heritage & Governance Districts';

    const ai = getGeminiClient();
    if (!ai) {
      return res.json({
        plainAnswer: `${state} has a rich democratic and cultural tradition in ${categoryName.toLowerCase()}. Citizens actively participate in local governance and community welfare.`,
        keyFacts: [
          `${state} pioneered key grassroots civic initiatives that shaped regional governance.`,
          `Historical leaders from ${state} mobilized mass participation for constitutional freedoms.`,
          `Local administrative institutions provide direct grievance redressal for residents.`
        ],
        followUpTip: `Explore your local district administration portal or state archives to discover historic town records in ${state}.`,
        isFallback: true
      });
    }

    const systemPrompt = `You are the Civic Learn State Historian & Civic Guide for ${state}, ${selectedCountry === 'IN' ? 'India' : 'United States'}.
Focus Topic: ${categoryName}.
User Question: "${question}".

LANGUAGE REQUIREMENT:
- Generate all responses in ${targetLanguageName} (language code: "${language}").

REQUIREMENTS:
1. Provide a calm, informative, plain-language answer in 2 to 4 sentences in ${targetLanguageName}.
2. Provide EXACTLY 3 distinct, fascinating, historically accurate key facts in ${targetLanguageName}.
3. Provide EXACTLY 1 actionable follow-up tip for citizen exploration or learning in ${state} in ${targetLanguageName}.
4. Tone: calm, textbook-meets-modern, engaging, accurate.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: `Answer this civic question about ${state} in ${targetLanguageName}: "${question}"`,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.3,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            plainAnswer: {
              type: Type.STRING,
              description: `A 2-4 sentence plain-language answer in ${targetLanguageName}.`
            },
            keyFacts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: `Exactly 3 bullet facts in ${targetLanguageName}.`
            },
            followUpTip: {
              type: Type.STRING,
              description: `Exactly 1 follow-up civic tip in ${targetLanguageName}.`
            }
          },
          required: ['plainAnswer', 'keyFacts', 'followUpTip']
        }
      }
    });

    const text = response.text ? response.text.trim() : '';
    if (!text) {
      throw new Error('Empty response from model');
    }

    const parsed = JSON.parse(text);
    return res.json({
      plainAnswer: parsed.plainAnswer,
      keyFacts: Array.isArray(parsed.keyFacts) ? parsed.keyFacts.slice(0, 3) : ['Key historical milestone', 'Notable civic contribution', 'Community legacy'],
      followUpTip: parsed.followUpTip || `Visit your local library or municipal archive in ${state}.`,
      isFallback: false
    });

  } catch (error) {
    console.error('Error in /api/state-insights-qa:', error);
    const { state } = req.body || {};
    return res.json({
      plainAnswer: `${state || 'The state'} has an enduring legacy of civic participation, local self-governance, and cultural heritage.`,
      keyFacts: [
        `Regional assemblies played a vital role in drafting local charters.`,
        `Community movements established enduring educational and civil rights institutions.`,
        `State ombudsman and public records laws empower active citizen participation.`
      ],
      followUpTip: `Check your state government open-data portal to review municipal budget allocations.`,
      isFallback: true
    });
  }
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Civic Learn API', time: new Date().toISOString() });
});

// Vite & Static Asset Handling
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Civic Learn server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
