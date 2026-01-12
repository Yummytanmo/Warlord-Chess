# Implementation Plan: Android Platform Migration

**Branch**: `001-android-port` | **Date**: 2026-01-12 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-android-port/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/commands/plan.md` for the execution workflow.

## Summary

Migrate the existing Warlord Chess web application (楚汉棋战) to Android platform using React Native within a Turborepo monorepo structure. The approach maximizes code reuse by extracting ~70% of game logic (game rules, hero skills, move validation, multiplayer state management) into shared packages, while implementing platform-specific UI layers for Web (Next.js + Konva) and Android (React Native + Skia/Canvas). Both platforms will share the same Socket.IO backend server for seamless cross-platform multiplayer gameplay.

## Technical Context

**Language/Version**: TypeScript 5.3 (shared), Java/Kotlin for native modules if needed
**Primary Dependencies**:
  - Shared: TypeScript 5.3, Socket.IO Client 4.7, Zustand 4.4
  - Web (existing): Next.js 14.0, React 18.2, Konva 9.3, React-Konva 18.2
  - Android (new): React Native 0.73+, React Native Skia or React Native Canvas, React Native Reanimated
  - Build: Turborepo or Nx for monorepo management

**Storage**:
  - Local: AsyncStorage for profiles, preferences, match history
  - Server: Existing Socket.IO server (no backend changes required)
  - Optional: Redis for production room persistence

**Testing**:
  - Shared: Vitest for unit tests, Testing Library
  - Web: Existing Vitest + Playwright E2E tests
  - Android: Jest + React Native Testing Library + Detox for E2E
  - Integration: Contract tests between shared packages and platform layers

**Target Platform**:
  - Android API 24+ (Android 7.0), covering 95%+ of active devices
  - 64-bit architectures (ARM64, x86_64)
  - Form factors: Phones (4-7"), Tablets (7-12"), Foldables

**Project Type**: Monorepo (Web + Mobile + Shared packages)

**Performance Goals**:
  - App startup: < 3 seconds (cold start)
  - Gameplay: 60 FPS animations
  - Multiplayer sync: < 1 second state synchronization
  - APK size: < 50MB
  - Memory: < 200MB RAM during gameplay
  - Battery: 3+ hours continuous gameplay

**Constraints**:
  - Must not disrupt existing Web development workflow
  - Web and Android must use same Socket.IO server
  - Offline capability required for local games
  - Must support cross-platform multiplayer (Web vs Android)
  - Chinese/English bilingual support

**Scale/Scope**:
  - Support 10,000 concurrent players across both platforms
  - 100+ Android device models
  - 6 heroes with unique skills
  - Local hotseat + AI + Online multiplayer modes
  - Player profiles with statistics and achievements

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**Status**: ✅ No constitution gates defined - project uses standard TypeScript/React ecosystem with conventional patterns.

## Project Structure

### Documentation (this feature)

```text
specs/001-android-port/
├── spec.md              # Feature specification (complete)
├── plan.md              # This file (implementation plan)
├── research.md          # Phase 0: Technical research and decisions
├── data-model.md        # Phase 1: Data model and entity definitions
├── quickstart.md        # Phase 1: Developer onboarding guide
├── contracts/           # Phase 1: API and protocol contracts
│   ├── socket-events.md # Socket.IO event schemas
│   ├── local-storage.md # Local storage schema
│   └── ai-api.md        # AI module interface
└── tasks.md             # Phase 2: Task breakdown (via /speckit.tasks)
```

### Source Code (monorepo transformation)

```text
warlord-chess/
├── apps/
│   ├── web/                    # Existing Next.js app (migrated from src/)
│   │   ├── app/                # Next.js 14 App Router
│   │   ├── components/         # Web-specific React components
│   │   ├── public/             # Static assets
│   │   ├── package.json
│   │   └── next.config.js
│   │
│   └── android/                # New React Native app
│       ├── src/
│       │   ├── components/     # Android-specific UI components
│       │   ├── navigation/     # React Navigation setup
│       │   ├── screens/        # Screen components
│       │   ├── hooks/          # React Native hooks
│       │   ├── utils/          # Platform utilities
│       │   └── App.tsx
│       ├── android/            # Native Android code
│       │   ├── app/src/main/   # Java/Kotlin native modules
│       │   └── build.gradle
│       ├── ios/                # iOS placeholder (future)
│       ├── package.json
│       ├── tsconfig.json
│       └── metro.config.js
│
├── packages/
│   ├── game-core/              # Shared game logic (70% reuse)
│   │   ├── src/
│   │   │   ├── gameManager.ts          # Core game engine
│   │   │   ├── moveValidator.ts        # Move validation rules
│   │   │   ├── skillEngine.ts          # Hero skill system
│   │   │   ├── board/                  # Board representation
│   │   │   ├── skills/                 # All hero implementations
│   │   │   │   ├── index.ts
│   │   │   │   ├── xiangyu.ts
│   │   │   │   ├── liubang.ts
│   │   │   │   ├── hanxin.ts
│   │   │   │   ├── xiaohe.ts
│   │   │   │   ├── zhangliang.ts
│   │   │   │   └── fankui.ts
│   │   │   ├── types/                  # Shared TypeScript types
│   │   │   └── utils.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── multiplayer/             # Shared multiplayer logic
│   │   ├── src/
│   │   │   ├── socketClient.ts         # Socket.IO client wrapper
│   │   │   ├── roomManager.ts          # Room management
│   │   │   ├── sessionUtils.ts         # Session utilities
│   │   │   └── types.ts                # Multiplayer types
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── state-management/        # Shared state logic
│   │   ├── src/
│   │   │   ├── gameStore.ts            # Zustand store definition
│   │   │   ├── persistence.ts          # Store persistence utilities
│   │   │   └── types.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── ui-constants/            # Shared UI constants
│   │   ├── src/
│   │   │   ├── heroes.ts               # Hero data (names, descriptions)
│   │   │   ├── colors.ts               # Color schemes
│   │   │   ├── themes.ts               # Theme definitions
│   │   │   └── i18n/                   # Translations
│   │   │       ├── zh-CN.ts
│   │   │       └── en-US.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── ai/                      # Shared AI logic (future)
│       ├── src/
│       │   ├── engine.ts                # Chess AI engine
│       │   ├── difficulty.ts            # Difficulty levels
│       │   └── skillStrategy.ts         # AI skill usage
│       ├── package.json
│       └── tsconfig.json
│
├── server.js                    # Socket.IO server (unchanged)
├── package.json                 # Root package.json (Turborepo config)
├── turbo.json                   # Turborepo configuration
├── tsconfig.base.json           # Base TypeScript config
└── docker-compose.yml           # Existing deployment config
```

**Structure Decision**: Monorepo using Turborepo for build orchestration. This structure:
- Separates shared business logic (game-core, multiplayer, state-management) from platform UI
- Allows independent development cycles for Web and Android
- Enables code sharing of ~70% (game rules, hero skills, multiplayer protocol)
- Maintains existing Web code with minimal disruption (migration from src/ to apps/web/)
- Scales to add iOS platform later (apps/ios/)

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| N/A | No constitutional violations | Monorepo structure is standard practice for cross-platform development |

## Phase 0: Research & Technical Decisions

**Status**: ✅ Complete - See [research.md](./research.md)

### Research Topics Covered

1. **Monorepo Tool Selection**: Turborepo vs Nx vs Lerna
2. **React Native Rendering**: Konva equivalent for mobile (Skia vs Canvas vs GL)
3. **State Management**: Zustand compatibility with React Native
4. **Navigation**: React Navigation vs Expo Router
5. **Local Storage**: AsyncStorage implementation and patterns
6. **Socket.IO on Mobile**: Known issues and solutions
7. **Code Splitting Strategy**: Extracting shared packages from existing codebase
8. **Deployment Pipeline**: APK signing, Google Play release, CI/CD
9. **Testing Strategy**: Unit, integration, and E2E testing setup
10. **Accessibility**: Screen reader support on Android

### Key Technical Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Monorepo Tool | Turborepo | Faster builds, simpler config, Vercel integration |
| Rendering Engine | React Native Skia | Best performance, GPU acceleration, Konva-like API |
| Navigation | React Navigation v6 | Industry standard, well-maintained, type-safe |
| State Manager | Zustand (shared) | Already used, minimal boilerplate, React Native compatible |
| Local Storage | AsyncStorage (MMKV) | Fast, async, type-safe with wrappers |
| Socket.IO Client | socket.io-client (shared) | Same as Web, proven compatibility |
| Testing | Jest + Detox | React Native ecosystem, reliable E2E |
| Build Tool | Metro + Gradle | React Native standard, optimized builds |

## Phase 1: Design & Contracts

**Status**: 🚧 In Progress

### Data Model

See [data-model.md](./data-model.md) for complete entity definitions, state transitions, and validation rules.

### API Contracts

See [contracts/](./contracts/) directory for protocol specifications:
- **socket-events.md**: Socket.IO event schemas (shared Web/Android)
- **local-storage.md**: AsyncStorage schema and keys
- **ai-api.md**: AI module interface contract

### Quickstart Guide

See [quickstart.md](./quickstart.md) for:
- Development environment setup
- Monorepo commands and workflows
- Testing and debugging procedures
- Deployment guides for both platforms

## Phase 2: Implementation Tasks

**Status**: ⏳ Not Started - Run `/speckit.tasks` to generate task breakdown

## Migration Strategy

### Phase 1: Foundation (Weeks 1-2)
1. Initialize Turborepo monorepo structure
2. Extract shared packages (game-core, multiplayer, state-management, ui-constants)
3. Set up React Native project with Metro bundler
4. Configure TypeScript and build pipelines

### Phase 2: Android Core Features (Weeks 3-5)
1. Implement navigation structure
2. Build shared UI components (buttons, cards, dialogs)
3. Implement AsyncStorage layer
4. Create hero selection screen
5. Build game board with touch controls

### Phase 3: Game Logic Integration (Weeks 6-7)
1. Integrate game-core package
2. Implement move validation and feedback
3. Add skill activation UI and effects
4. Build game status and controls panel

### Phase 4: Multiplayer (Weeks 8-9)
1. Integrate Socket.IO client
2. Implement room creation/joining
3. Add real-time game state sync
4. Handle reconnection and error states

### Phase 5: Advanced Features (Weeks 10-11)
1. Implement player profiles and statistics
2. Add achievement system
3. Build settings and preferences
4. Implement AI opponent (Easy/Medium/Hard)

### Phase 6: Polish & Testing (Weeks 12-13)
1. Performance optimization
2. Accessibility features
3. Internationalization (i18n)
4. Comprehensive testing (unit, integration, E2E)
5. Device compatibility testing

### Phase 7: Deployment (Week 14)
1. Configure APK signing
2. Set up CI/CD pipeline
3. Google Play Store submission
4. Documentation and handoff

## Server Requirements

### No Server Changes Required

The existing Socket.IO server (server.js) supports both Web and Android clients without modification:

```javascript
// Existing server code works for both platforms
io.on('connection', (socket) => {
  socket.on('createRoom', handleCreateRoom);
  socket.on('joinRoom', handleJoinRoom);
  socket.on('makeMove', handleMakeMove);
  // ... all existing handlers work for Android too
});
```

### CORS Configuration Update

Only change needed: Add Android app origin to CORS config:

```javascript
// server.js
const io = new SocketIOServer(server, {
  cors: {
    origin: [
      'http://localhost:3000',              // Web dev
      'https://your-web-domain.com',        // Web prod
      'capacitor://localhost',              // Capacitor (if used)
      'http://localhost:8081',              // Android Metro dev
    ],
    credentials: true,
  },
});
```

### Shared Protocol

Both platforms use identical Socket.IO events:
- `createRoom`, `joinRoom`, `leaveRoom`
- `heroSelected`, `gameStarted`
- `makeMove`, `moveRejected`
- `activateSkill`, `skillEffect`
- `requestDraw`, `requestUndo`, `resign`
- `gameStateUpdate`, `opponentDisconnected`

## Cross-Platform Compatibility

### Gameplay Compatibility Matrix

| Web Player | Android Player | Result |
|------------|----------------|--------|
| ✅ Yes | ✅ Yes | ✅ Full multiplayer support |
| ✅ Yes | ✅ Yes | ✅ Same server, same protocol |
| ✅ Yes | ✅ Yes | ✅ Identical game rules and mechanics |

### Version Compatibility

- Web and Android will share the same game protocol version
- Protocol version negotiated during connection handshake
- Graceful degradation for incompatible versions (show "update required" message)

## Risk Mitigation

| Risk | Probability | Impact | Mitigation |
|------|------------|--------|------------|
| Konva → Skia migration complexity | Medium | High | POC early, create abstraction layer |
| Performance on low-end devices | Medium | Medium | Target low-end device for testing, optimize rendering |
| Socket.IO stability on mobile | Low | High | Use proven socket.io-client, add reconnection logic |
| Monorepo build complexity | Low | Medium | Start simple with Turborepo, document thoroughly |
| Google Play rejection | Low | High | Follow policies strictly, test thoroughly on real devices |

## Success Metrics

### Technical Metrics
- ✅ 70%+ code reuse between Web and Android (game logic)
- ✅ APK size < 50MB
- ✅ 60 FPS gameplay on mid-range devices
- ✅ < 1s multiplayer state sync
- ✅ < 1% crash rate in production

### Developer Experience Metrics
- ✅ Shared packages can be developed and tested independently
- ✅ Web and Android can be released independently
- ✅ Build time < 2 minutes for incremental changes
- ✅ New developer onboarding < 1 day

### Business Metrics
- ✅ 90%+ first-game completion rate
- ✅ 75%+ 7-day retention rate
- ✅ 4.0+ Google Play rating within 3 months
- ✅ 10,000+ concurrent players supported

## Next Steps

1. ✅ Review this implementation plan
2. ✅ Read [research.md](./research.md) for technical decisions
3. ✅ Review [data-model.md](./data-model.md) for entity definitions
4. ⏳ Run `/speckit.tasks` to generate detailed task breakdown
5. ⏳ Begin Phase 1 foundation work

---

**Plan Version**: 1.0
**Last Updated**: 2026-01-12
**Status**: Ready for task breakdown phase
