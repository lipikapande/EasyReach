const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const pdf = require("pdf-parse");

const app = express();
const PORT = process.env.PORT || 8080;

app.set("trust proxy", true);

if (!process.env.GEMINI_API_KEY) {
  console.error("GEMINI_API_KEY is not set. Exiting.");
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

const ALLOWED_EXTENSION_ID = process.env.EXTENSION_ID || "";

app.use(helmet());

const allowedOrigins = [
  ALLOWED_EXTENSION_ID ? `chrome-extension://${ALLOWED_EXTENSION_ID}` : null,
  "http://localhost:3000",
  "http://localhost:8080",
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.warn("Blocked request from origin:", origin);
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "X-Extension-Token"],
  }),
);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down." },
  trust: true,
});
app.use(limiter);

const cvLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: "CV upload limit reached. Try again in an hour." },
  trust: true,
});

app.use(express.json({ limit: "6mb" }));

function checkExtensionToken(req, res, next) {
  const secret = process.env.EXTENSION_SECRET;
  if (!secret) return next();
  const token = req.headers["x-extension-token"];
  if (!token || token !== secret)
    return res.status(403).json({ error: "Forbidden" });
  next();
}

function validateString(value, name, maxLength) {
  if (typeof value !== "string") throw new Error("Invalid " + name);
  if (value.length > maxLength) throw new Error(name + " exceeds max length");
  return value.trim();
}

function validateMessageType(type) {
  const allowed = ["email", "linkedin", "followup"];
  if (!allowed.includes(type)) throw new Error("Invalid message type");
  return type;
}

function validateTone(tone) {
  const allowed = ["casual", "professional", "enthusiastic"];
  if (!allowed.includes(tone)) throw new Error("Invalid tone");
  return tone;
}

function validateLength(length) {
  const allowed = ["short", "medium", "long"];
  if (!allowed.includes(length)) throw new Error("Invalid length");
  return length;
}

function validateCvProfile(profile) {
  if (typeof profile !== "object" || profile === null)
    throw new Error("Invalid CV profile");
  return {
    name: typeof profile.name === "string" ? profile.name.slice(0, 200) : "",
    summary:
      typeof profile.summary === "string" ? profile.summary.slice(0, 500) : "",
    skills: Array.isArray(profile.skills)
      ? profile.skills.slice(0, 30).map(function (s) {
          return String(s).slice(0, 100);
        })
      : [],
    experience: Array.isArray(profile.experience)
      ? profile.experience.slice(0, 10)
      : [],
    education: Array.isArray(profile.education)
      ? profile.education.slice(0, 5)
      : [],
    projects: Array.isArray(profile.projects)
      ? profile.projects.slice(0, 10)
      : [],
  };
}

app.get("/", function (req, res) {
  res.json({ status: "EasyReach backend running" });
});

app.post(
  "/parse-cv",
  cvLimiter,
  checkExtensionToken,
  async function (req, res) {
    try {
      let cvText = req.body.cvText;

      if (!cvText || typeof cvText !== "string") {
        return res.status(400).json({ error: "No CV text provided" });
      }

      if (cvText.startsWith("__PDF_BASE64__")) {
        const base64Data = cvText.replace("__PDF_BASE64__", "");
        if (base64Data.length > 7 * 1024 * 1024) {
          return res.status(400).json({ error: "PDF too large. Max 5MB." });
        }
        const buffer = Buffer.from(base64Data, "base64");
        const parsed = await pdf(buffer);
        cvText = parsed.text;
      }

      const trimmedCV = cvText.slice(0, 4000);

      const prompt = `You are a CV parser. Extract key information from the following CV and return a structured JSON object.

Return ONLY valid JSON with no explanation or markdown. Use this exact structure:
{
  "name": "Full name",
  "summary": "2-3 sentence professional summary",
  "skills": ["skill1", "skill2", "skill3"],
  "experience": [
    {
      "role": "Job title",
      "company": "Company name",
      "duration": "Duration",
      "highlights": ["key achievement or responsibility"]
    }
  ],
  "education": [
    {
      "degree": "Degree name",
      "institution": "Institution name",
      "year": "Year or expected year",
      "score": "CGPA/Percentage/Marks with unit (e.g., '9.38 CGPA' or '93.8%'), null if not mentioned"
    }
  ],
  "projects": [
    {
      "name": "Project name",
      "description": "1-2 sentence description",
      "link": "GitHub/project link if available, otherwise null"
    }
  ],
  "achievements": ["achievement or award 1", "achievement 2"],
  "certifications": ["certification 1", "certification 2"],
  "publications": ["publication 1", "publication 2"],
  "patents": ["patent 1", "patent 2"]
}

If any section is not present in the CV, return an empty array [] for that field.

CV content:
${trimmedCV}`;

      const result = await model.generateContent(prompt);
      const rawText = result.response.text().trim();
      const cleaned = rawText
        .replace(/^```json\n?/, "")
        .replace(/\n?```$/, "")
        .trim();
      const profile = JSON.parse(cleaned);

      if (profile.name) {
        profile.name = toTitleCase(profile.name);
      }

      res.json({ profile });
    } catch (err) {
      console.error("parse-cv error:", err.message);
      res.status(500).json({ error: "Failed to parse CV" });
    }
  },
);

app.post("/generate", checkExtensionToken, async function (req, res) {
  try {
    const type = req.body.type;
    const tone = req.body.tone || "professional";
    const length = req.body.length || "medium";
    const customInstructions = req.body.customInstructions || "";
    const pageData = req.body.pageData;
    const cvProfile = req.body.cvProfile;

    const validatedType = validateMessageType(type);
    const validatedTone = validateTone(tone);
    const validatedLength = validateLength(length);
    const validatedProfile = validateCvProfile(cvProfile);

    if (!pageData || typeof pageData !== "object") {
      return res.status(400).json({ error: "Invalid page data" });
    }

    const pageTitle = validateString(
      pageData.pageTitle || "",
      "pageTitle",
      300,
    );
    const pageUrl = validateString(pageData.pageUrl || "", "pageUrl", 500);
    const bodyText = validateString(pageData.bodyText || "", "bodyText", 5000);

    const profileSummary = buildProfileSummary(validatedProfile);
    const prompt = buildPrompt(
      validatedType,
      validatedTone,
      validatedLength,
      customInstructions,
      {
        pageTitle,
        pageUrl,
        bodyText,
        profileSummary,
      },
    );

    const result = await model.generateContent(prompt);
    const rawText = result.response.text().trim();
    const cleaned = rawText
      .replace(/^```json\n?/, "")
      .replace(/\n?```$/, "")
      .trim();
    const parsed = JSON.parse(cleaned);

    res.json(parsed);
  } catch (err) {
    console.error("generate error:", err.message);
    const isClientError = err.message.includes("Invalid");
    res.status(isClientError ? 400 : 500).json({
      error: isClientError ? err.message : "Failed to generate message",
    });
  }
});

function buildProfileSummary(profile) {
  const parts = [
    "Name: " + (profile.name || "N/A"),
    "Summary: " + (profile.summary || "N/A"),
    "Skills: " + profile.skills.join(", "),
  ];

  if (profile.education && profile.education.length > 0) {
    parts.push(
      "Education: " +
        profile.education
          .map(function (e) {
            return (
              e.degree +
              " from " +
              e.institution +
              (e.score ? " (" + e.score + ")" : "")
            );
          })
          .join("; "),
    );
  }

  if (profile.experience && profile.experience.length > 0) {
    parts.push(
      "Experience: " +
        profile.experience
          .map(function (e) {
            return e.role + " at " + e.company;
          })
          .join("; "),
    );
  }

  if (profile.projects && profile.projects.length > 0) {
    parts.push(
      "Projects: " +
        profile.projects
          .map(function (p) {
            return p.name;
          })
          .join(", "),
    );
  }

  if (profile.achievements && profile.achievements.length > 0) {
    parts.push("Achievements: " + profile.achievements.join(", "));
  }

  if (profile.certifications && profile.certifications.length > 0) {
    parts.push("Certifications: " + profile.certifications.join(", "));
  }

  if (profile.publications && profile.publications.length > 0) {
    parts.push("Publications: " + profile.publications.join(", "));
  }

  if (profile.patents && profile.patents.length > 0) {
    parts.push("Patents: " + profile.patents.join(", "));
  }

  return parts.join("\n");
}

function buildPrompt(type, tone, length, customInstructions, context) {
  const ctx =
    "Page Title: " +
    context.pageTitle +
    "\nURL: " +
    context.pageUrl +
    "\nPage Content:\n" +
    context.bodyText.slice(0, 2000) +
    "\n\nStudent Profile:\n" +
    context.profileSummary;

  const toneGuide = {
    casual:
      "Write in a friendly, conversational tone. Use contractions and be approachable.",
    professional: "Write in a polished, professional tone. Be direct but warm.",
    enthusiastic:
      "Write with energy and excitement. Show genuine passion for the opportunity.",
  };

  const lengthGuide = {
    short: "2 short paragraphs maximum. Be extremely concise.",
    medium: "3-4 paragraphs. Balance detail with brevity.",
    long: "5+ paragraphs. Provide comprehensive detail and examples.",
  };

  const customNote = customInstructions
    ? "\n\nADDITIONAL INSTRUCTIONS (MUST FOLLOW):\n" + customInstructions
    : "";

  const base =
    "Return ONLY valid JSON with no explanation or markdown code fences.";

  if (type === "email") {
    return (
      "Help a student write a highly natural, human-sounding cold email for an internship.\n\n" +
      "Write fully in FIRST PERSON using 'I' and 'my'. Never refer to the student in third person. Never repeat the student's name inside the body. Use the student's real name ONLY in the final signature.\n\n" +
      "The email must feel written by a real student — not corporate, not robotic, not like a resume summary.\n\n" +
      "AVOID:\n" +
      "- Buzzwords like 'leveraged', 'honed', 'robust understanding', 'utilized', 'dynamic', 'passionate about leveraging'\n" +
      "- Overly long sentences\n" +
      "- Generic praise\n" +
      "- Repeating the job description\n\n" +
      "DO:\n" +
      "- Keep sentences clean and direct\n" +
      "- Mention 1 specific project or skill and why it is relevant\n" +
      "- Show genuine interest in the company or role\n" +
      "- End with a clear but polite call to action\n\n" +
      "TONE: " +
      toneGuide[tone] +
      "\n\nLENGTH: " +
      lengthGuide[length] +
      "\n\n- Specific compelling subject line\n- Highlight 1-2 relevant skills/projects\n- Clear call to action" +
      customNote +
      "\n\n" +
      base +
      '\nFormat: {"subject": "...", "message": "..."}\n\nContext:\n' +
      ctx
    );
  }
  if (type === "linkedin") {
    return (
      "Help a student write a short, natural LinkedIn connection request.\n\n" +
      "Write fully in FIRST PERSON. Do not refer to the student in third person. Do not sound corporate or templated.\n\n" +
      "It should feel like a real person quickly reaching out — concise, warm, and specific.\n\n" +
      "AVOID:\n" +
      "- Resume summaries\n" +
      "- Formal email structure\n" +
      "- Generic lines like 'I am reaching out to express interest'\n\n" +
      "DO:\n" +
      "- Mention something specific about their role, company, or work\n" +
      "- Keep it under 300 characters\n" +
      "- Sound confident but not desperate\n\n" +
      // "TONE: " +
      // toneGuide[tone] +
      // "\n\nReturn ONLY valid JSON with no explanation or markdown code fences." +
      // '\nFormat: {"message": "..."}\n\nContext:\n' +
      // ctx
      "TONE: " +
      toneGuide[tone] +
      "\n\nLENGTH: " +
      lengthGuide[length] +
      "\n\n- Specific compelling subject line\n- Highlight 1-2 relevant skills/projects\n- Clear call to action" +
      customNote +
      "\n\n" +
      base +
      '\nFormat: {"subject": "...", "message": "..."}\n\nContext:\n' +
      ctx
    );
  }
  if (type === "followup") {
    return (
      "Help a student write a polite follow-up message after applying or sending a cold email.\n\n" +
      "Write fully in FIRST PERSON. Keep it concise and natural.\n\n" +
      "The tone should be respectful and confident — not pushy, not apologetic.\n\n" +
      "AVOID:\n" +
      "- Overexplaining\n" +
      "- Repeating the entire original email\n" +
      "- Sounding desperate\n\n" +
      "DO:\n" +
      "- Briefly restate interest\n" +
      "- Gently ask if there are updates\n" +
      "- Keep it shorter than the original message\n\n" +
      "TONE: " +
      toneGuide[tone] +
      "\n\nLENGTH: " +
      lengthGuide[length] +
      "\n\n- Specific compelling subject line\n- Highlight 1-2 relevant skills/projects\n- Clear call to action" +
      customNote +
      "\n\n" +
      base +
      '\nFormat: {"subject": "...", "message": "..."}\n\nContext:\n' +
      ctx
    );
  }
}

function toTitleCase(str) {
  if (!str) return str;
  return str
    .toLowerCase()
    .split(" ")
    .map(function (word) {
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

app.use(function (req, res) {
  res.status(404).json({ error: "Not found" });
});
app.use(function (err, req, res, next) {
  console.error("Unhandled error:", err.message);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, function () {
  console.log("EasyReach backend running on port " + PORT);
});
