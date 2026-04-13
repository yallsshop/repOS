# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Contains:
- **RepVault** - Personal Car Sales CRM mobile app (Expo / React Native)
- **API Server** - Shared Express backend (currently minimal, RepVault uses AsyncStorage)
- **Mockup Sandbox** - UI prototyping environment

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5 (minimal, RepVault is primarily frontend)
- **Database**: AsyncStorage (local, offline-first) for RepVault
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## RepVault App

### Architecture
- **Framework**: Expo (React Native) with expo-router file-based routing
- **Navigation**: 6-tab bottom navigation (Dashboard, Leads, AI Agent, Tools, Marketing, Profile)
- **Storage**: AsyncStorage via `lib/storage.ts` (offline-first, no backend required)
- **AI**: Google Gemini API integration (user-provided API key stored in settings)
- **Theme**: Gold/charcoal color scheme, dark/light mode via `constants/colors.ts` + `useColors()` hook

### Key Files
- `artifacts/repvault/lib/storage.ts` - Local DB CRUD via AsyncStorage
- `artifacts/repvault/lib/gemini.ts` - Gemini API calls with CRM function-calling tools
- `artifacts/repvault/contexts/AppContext.tsx` - Global state for leads, activities, deals, settings
- `artifacts/repvault/constants/colors.ts` - Design tokens (light + dark)
- `artifacts/repvault/app/(tabs)/` - All 6 tabs

### Features
1. **Dashboard**: Pipeline metrics, follow-up alerts, AI insights, recent leads
2. **Leads**: Searchable/filterable lead list with stages
3. **AI Voice Agent**: Text-to-Gemini chat with CRM function-calling (reads/writes leads, logs activities, drafts messages)
4. **Tools**: Payment Calculator, Commission Forecaster, Test Drive Logger, VIN Lookup
5. **Marketing**: AI-generated postcards/infographics (birthday, delivery thank-you, referrals)
6. **Profile**: Gemini API key config, model selection, dark/light mode, data management

### AI Models Supported
- gemini-2.0-flash (default, fast)
- gemini-2.5-flash-preview-05-20
- gemini-2.5-pro-preview-06-05
- gemini-2.5-flash-lite-preview-06-17
- Image: gemini-2.0-flash-preview-image-generation / imagen-3.0-generate-002

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
