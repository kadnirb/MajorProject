# 🧊 BlenderMind

Control Blender 3D with plain English via a web UI.
Powered by **Groq AI** (free) + **Blender MCP**.

## Setup (one time)

### 1. Get free Groq API key
- Go to https://console.groq.com
- Sign up free (no credit card)
- Create an API key
- Paste it in `server/.env`

### 2. Setup Blender MCP
- Open Blender
- Press N → MCP tab → Start MCP Server (port 9876)

### 3. Install dependencies
```
npm install
npm run install:all
```

## Run
```
npm run dev
```
Open → http://localhost:3000
