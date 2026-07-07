# EasyReach

AI-powered Chrome extension for automating internship outreach workflows through intelligent resume parsing, job description extraction, and personalized message generation.

## Overview

EasyReach streamlines the internship application process by combining browser-based context extraction with Large Language Models (LLMs). The extension analyzes the active job posting, extracts recruiter contact information, processes the user's resume into a structured profile, and generates tailored outreach messages for different communication channels.

The project follows a client-server architecture consisting of a Chrome Extension frontend and a Node.js backend powered by Google's Gemini API.

---

## Key Features

### Resume Parsing and Profile Generation

- Supports PDF and TXT resume uploads
- Extracts text from uploaded resumes
- Uses Gemini 2.5 Flash to transform unstructured resume data into a structured profile
- Generates standardized fields including:
  - Professional summary
  - Skills
  - Education
  - Experience
  - Projects
  - Certifications
  - Achievements
  - Publications
  - Patents

### Webpage Context Extraction

- Scrapes visible content from the active webpage
- Extracts:
  - Page title
  - URL
  - Job description content
  - Recruiter email addresses
- Filters hidden DOM elements and non-relevant content
- Performs email deduplication and cleanup

### AI-Powered Outreach Generation

Generates:

- Cold outreach emails
- LinkedIn connection messages
- Application follow-up messages

Messages are personalized using:

- Resume profile data
- Job description context
- User-defined preferences
- Custom instructions

### Customization Engine

Users can configure:

#### Tone

- Professional
- Casual
- Enthusiastic

#### Length

- Short
- Medium
- Long

#### Custom Instructions

Supports reusable prompt engineering through:

- Global instructions
- Message-specific instructions
- Tone-length-message combinations

### Persistent User Preferences

Uses Chrome Storage API to maintain:

- Parsed resume profile
- Communication preferences
- Saved instructions
- Application settings

---

## System Architecture

```text
┌──────────────────────────┐
│     Chrome Extension     │
├──────────────────────────┤
│ popup.html               │
│ popup.js                 │
│ content.js               │
│ background.js            │
└────────────┬─────────────┘
             │
             │ HTTPS
             ▼
┌──────────────────────────┐
│      Express Server      │
├──────────────────────────┤
│ Validation Layer         │
│ Security Middleware      │
│ Resume Processing        │
│ Prompt Construction      │
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│      Gemini 2.5 Flash    │
└──────────────────────────┘
```

---

## Technical Workflow

### Resume Processing Pipeline

1. User uploads a PDF or TXT resume
2. Extension converts file content into text
3. Resume data is sent to `/parse-cv`
4. Backend validates input
5. PDF resumes are parsed using `pdf-parse`
6. Gemini extracts structured information
7. Structured profile is stored in Chrome Storage

### Job Analysis Pipeline

1. User opens a job posting page
2. Extension scans the DOM
3. Visible content is extracted
4. Recruiter emails are identified using regex matching
5. Page metadata is collected
6. Context is packaged for AI generation

### Message Generation Pipeline

1. User selects outreach type
2. Preferences are loaded
3. Resume profile is retrieved
4. Webpage context is attached
5. Dynamic prompts are constructed
6. Gemini generates structured JSON output
7. Extension renders the final message

---

## Project Structure

```text
easyreach/
│
├── backend/
│   ├── Dockerfile
│   ├── index.js
│   ├── package.json
│   └── package-lock.json
│
├── extension/
│   ├── manifest.json
│   ├── popup.html
│   │
│   ├── scripts/
│   │   ├── background.js
│   │   ├── content.js
│   │   └── popup.js
│   │
│   └── styles/
│       └── popup.css
│
└── README.md
```

---

## Chrome Extension Components

### popup.js

Primary application controller responsible for:

- Resume upload handling
- User preference management
- Chrome Storage integration
- API communication
- UI state transitions
- Message generation workflow

### content.js

Responsible for webpage analysis:

- DOM traversal
- Visible text extraction
- Email discovery
- Context collection
- Page metadata extraction

### background.js

Service worker used for extension lifecycle management.

### manifest.json

Defines:

- Extension permissions
- Service worker configuration
- Popup entry point
- Runtime capabilities

---

## Backend Architecture

### Express API

The backend exposes two primary endpoints.

#### POST `/parse-cv`

Processes resumes and generates structured profile data.

Input:

```json
{
  "cvText": "resume content"
}
```

Output:

```json
{
  "profile": {
    "name": "...",
    "summary": "...",
    "skills": [],
    "education": [],
    "experience": [],
    "projects": []
  }
}
```

---

#### POST `/generate`

Generates personalized outreach messages.

Input:

```json
{
  "type": "email",
  "tone": "professional",
  "length": "medium",
  "pageData": {},
  "cvProfile": {}
}
```

Output:

```json
{
  "subject": "...",
  "message": "..."
}
```

---

## Prompt Engineering

The system dynamically constructs prompts using:

### Resume Context

- Skills
- Projects
- Education
- Experience
- Achievements

### Job Context

- Page title
- Job description
- Company information
- URL metadata

### User Preferences

- Tone
- Length
- Custom instructions

Different prompt templates are used for:

- Emails
- LinkedIn messages
- Follow-ups

This enables channel-specific content generation while maintaining personalization.

---

## Security Features

### Input Validation

Validates:

- Message type
- Tone
- Length
- Profile structure
- Page data

### Rate Limiting

General API:

```text
30 requests / 15 minutes
```

CV Processing:

```text
5 uploads / hour
```

### CORS Protection

Restricts requests to:

- Authorized Chrome extension origins
- Local development environments

### Security Headers

Implemented using Helmet middleware.

### Extension Authentication

Uses extension-specific request tokens through custom headers.

---

## Tech Stack

### Frontend

- Chrome Extensions API
- JavaScript (ES6+)
- HTML5
- CSS3

### Backend

- Node.js
- Express.js
- CORS
- Helmet
- Express Rate Limit

### AI

- Google Gemini 2.5 Flash
- Prompt Engineering

### Document Processing

- pdf-parse

### Storage

- Chrome Storage API

### Deployment

- Docker
- Google Cloud Run

---

## Installation

### Backend

```bash
cd backend
npm install
```

Create a `.env` file:

```env
GEMINI_API_KEY=your_api_key
EXTENSION_SECRET=your_secret
EXTENSION_ID=your_extension_id
PORT=8080
```

Start the server:

```bash
npm start
```

---

### Chrome Extension

1. Open Chrome Extensions

```text
chrome://extensions
```

2. Enable Developer Mode

3. Click **Load Unpacked**

4. Select the `extension` directory

---

## Future Enhancements

- Multi-resume support
- ATS compatibility analysis
- Cover letter generation
- Application tracking dashboard
- Gmail integration
- LinkedIn automation
- Multi-provider LLM support
- Vector-based profile memory

---

## Technical Highlights

- Built using Chrome Extension Manifest V3
- Structured resume parsing using Gemini
- Dynamic prompt engineering framework
- DOM-based job description extraction
- Automatic recruiter email discovery
- Secure backend with rate limiting and origin validation
- Persistent user preference management
- Dockerized deployment architecture
- Cloud-native backend deployment
