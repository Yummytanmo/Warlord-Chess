# Tasks: Android Platform Migration

**Input**: Design documents from `/specs/001-android-port/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)
- Include exact file paths in descriptions

## Path Conventions

- **Monorepo Structure**: `apps/web/`, `apps/android/`, `packages/`
- **Shared Packages**: `packages/game-core/`, `packages/multiplayer/`, `packages/state-management/`, `packages/ui-constants/`, `packages/storage/`, `packages/ai/`
- **Web App**: Migrated from `src/` to `apps/web/`
- **Android App**: Created in `apps/android/`

---

## Phase 1: Setup (Monorepo Foundation)

**Purpose**: Initialize Turborepo monorepo structure and prepare for code extraction

- [ ] T001 Initialize Turborepo monorepo in root package.json with workspace configuration
- [ ] T002 Create directory structure: apps/, packages/ at repository root
- [ ] T003 [P] Install Turborepo globally and configure turbo.json with build pipelines
- [ ] T004 [P] Create base TypeScript configuration in tsconfig.base.json for all workspaces
- [ ] T005 [P] Initialize apps/web/package.json and migrate existing src/ to apps/web/
- [ ] T006 [P] Create apps/android/package.json with React Native 0.73+ dependencies
- [ ] T007 [P] Create packages/game-core/package.json for shared game logic
- [ ] T008 [P] Create packages/multiplayer/package.json for Socket.IO client
- [ ] T009 [P] Create packages/state-management/package.json for Zustand store
- [ ] T010 [P] Create packages/ui-constants/package.json for shared UI data
- [ ] T011 [P] Create packages/storage/package.json for AsyncStorage/MMKV wrapper
- [ ] T012 [P] Create packages/ai/package.json for AI opponent module
- [ ] T013 Configure Metro bundler in apps/android/metro.config.js for React Native
- [ ] T014 [P] Update root .gitignore for monorepo (node_modules in each workspace)
- [ ] T015 [P] Add workspace scripts to root package.json (turbo run build, dev, test, lint)

**Checkpoint**: Monorepo structure initialized, all workspace packages created

---

## Phase 2: Foundational (Shared Packages Extraction)

**Purpose**: Extract shared business logic from existing codebase into reusable packages

**⚠️ CRITICAL**: This phase MUST complete before any user story implementation begins. Web and Android both depend on these shared packages.

### Package: game-core (Game Rules & Logic)

- [ ] T016 [P] Create packages/game-core/src/types/ with shared TypeScript types (Piece, Position, Board, GameState, Hero, Move, SkillState)
- [ ] T017 [P] Extract src/lib/gameManager.ts to packages/game-core/src/gameManager.ts
- [ ] T018 [P] Extract src/lib/moveValidator.ts to packages/game-core/src/moveValidator.ts
- [ ] T019 [P] Extract src/lib/skillEngine.ts to packages/game-core/src/skillEngine.ts
- [ ] T020 [P] Extract src/lib/pieceSetup.ts to packages/game-core/src/pieceSetup.ts
- [ ] T021 [P] Extract src/lib/utils.ts to packages/game-core/src/utils.ts
- [ ] T022 [P] Extract all hero skill files from src/lib/skills/ to packages/game-core/src/skills/
- [ ] T023 [P] Create packages/game-core/src/index.ts exporting all public APIs
- [ ] T024 Create packages/game-core/package.json with dependencies (no React dependencies, pure TypeScript)
- [ ] T025 Create packages/game-core/tsconfig.json extending base config
- [ ] T026 Write unit tests for game-core in packages/game-core/src/__tests__/

### Package: multiplayer (Socket.IO Client)

- [ ] T027 [P] Create packages/multiplayer/src/types/ with multiplayer types (GameRoom, SocketEvents)
- [ ] T028 [P] Extract src/lib/multiplayer/socketClient.ts to packages/multiplayer/src/socketClient.ts
- [ ] T029 [P] Extract src/lib/multiplayer/roomManager.ts to packages/multiplayer/src/roomManager.ts
- [ ] T030 [P] Extract src/lib/multiplayer/sessionUtils.ts to packages/multiplayer/src/sessionUtils.ts
- [ ] T031 [P] Create packages/multiplayer/src/index.ts exporting socket client wrapper
- [ ] T032 Create packages/multiplayer/package.json with socket.io-client dependency
- [ ] T033 Create packages/multiplayer/tsconfig.json extending base config
- [ ] T034 Write integration tests for multiplayer in packages/multiplayer/src/__tests__/

### Package: state-management (Zustand Store)

- [ ] T035 [P] Extract src/store/gameStore.ts to packages/state-management/src/gameStore.ts
- [ ] T036 [P] Create packages/state-management/src/persistence.ts for store persistence utilities
- [ ] T037 [P] Create packages/state-management/src/types/ with store types
- [ ] T038 [P] Create packages/state-management/src/index.ts exporting Zustand store
- [ ] T039 Create packages/state-management/package.json with zustand dependency
- [ ] T040 Create packages/state-management/tsconfig.json extending base config
- [ ] T041 Write unit tests for store in packages/state-management/src/__tests__/

### Package: ui-constants (Hero Data, Themes, i18n)

- [ ] T042 [P] Extract src/lib/heroes.ts to packages/ui-constants/src/heroes.ts (all 6 hero definitions)
- [ ] T043 [P] Create packages/ui-constants/src/colors.ts with color schemes (light/dark)
- [ ] T044 [P] Create packages/ui-constants/src/themes.ts with theme definitions
- [ ] T045 [P] Create packages/ui-constants/src/i18n/zh-CN.ts with Chinese translations
- [ ] T046 [P] Create packages/ui-constants/src/i18n/en-US.ts with English translations
- [ ] T047 [P] Create packages/ui-constants/src/i18n/index.ts exporting i18n utilities
- [ ] T048 [P] Create packages/ui-constants/src/index.ts exporting all constants
- [ ] T049 Create packages/ui-constants/package.json (no dependencies)
- [ ] T050 Create packages/ui-constants/tsconfig.json extending base config

### Package: storage (AsyncStorage/MMKV Wrapper)

- [ ] T051 [P] Create packages/storage/src/storage.ts with platform abstraction interface (StorageAdapter)
- [ ] T052 [P] Create packages/storage/src/web-adapter.ts for localStorage implementation
- [ ] T053 [P] Create packages/storage/src/android-adapter.ts for MMKV implementation
- [ ] T054 [P] Create packages/storage/src/keys.ts with storage key constants
- [ ] T055 [P] Create packages/storage/src/profile.ts with PlayerProfile CRUD operations
- [ ] T056 [P] Create packages/storage/src/history.ts with match history operations
- [ ] T057 [P] Create packages/storage/src/preferences.ts with preferences operations
- [ ] T058 [P] Create packages/storage/src/achievements.ts with achievements operations
- [ ] T059 [P] Create packages/storage/src/index.ts exporting all storage operations
- [ ] T060 Create packages/storage/package.json with @react-native-community/async-storage or react-native-mmkv dependency
- [ ] T061 Create packages/storage/tsconfig.json extending base config
- [ ] T062 Write unit tests for storage in packages/storage/src/__tests__/

### Package: ai (AI Opponent)

- [ ] T063 [P] Create packages/ai/src/types/ with AI types (AIMove, AIDifficulty, SkillDecision, DifficultyConfig)
- [ ] T064 [P] Create packages/ai/src/engine.ts with AIEngine interface
- [ ] T065 [P] Create packages/ai/src/difficulty.ts with difficulty configurations (easy/medium/hard)
- [ ] T066 [P] Create packages/ai/src/algorithm/minimax.ts with minimax algorithm and alpha-beta pruning
- [ ] T067 [P] Create packages/ai/src/algorithm/evaluation.ts with position evaluation functions
- [ ] T068 [P] Create packages/ai/src/skill-strategy.ts with AI skill activation logic
- [ ] T069 [P] Create packages/ai/src/hero-strategies/ with hero-specific AI behaviors (xiangyu.ts, liubang.ts, etc.)
- [ ] T070 [P] Create packages/ai/src/index.ts exporting AIEngine
- [ ] T071 Create packages/ai/package.json (no React dependencies)
- [ ] T072 Create packages/ai/tsconfig.json extending base config
- [ ] T073 Write unit tests for AI in packages/ai/src/__tests__/

### Build Configuration

- [ ] T074 [P] Update apps/web/package.json to depend on @warlord-chess/game-core, @warlord-chess/multiplayer, @warlord-chess/state-management, @warlord-chess/ui-constants
- [ ] T075 [P] Update apps/android/package.json to depend on all shared packages
- [ ] T076 [P] Configure turborepo pipeline in turbo.json (build, dev, test, lint tasks)
- [ ] T077 [P] Update apps/web imports to use shared packages (e.g., @warlord-chess/game-core)
- [ ] T078 Verify all shared packages build successfully: turbo run build --filter=@warlord-chess/*
- [ ] T079 Verify Web app still works after refactoring: cd apps/web && npm run dev

**Checkpoint**: Foundation complete - all shared packages extracted and building. User story implementation can now begin in parallel.

---

## Phase 3: User Story 1 - Local Single-Player Game (Priority: P1) 🎯 MVP

**Goal**: Deliver core mobile gameplay experience with touch controls, hero selection, local hotseat mode, and all game mechanics working offline

**Independent Test**: Install APK on Android device, launch app, complete full local game with hero selection, piece movement, skill activation, check/checkmate detection

### Android App Foundation

- [ ] T080 [P] [US1] Initialize React Native app in apps/android/ with npx react-native init WarlordChess
- [ ] T081 [P] [US1] Configure apps/android/app/build.gradle for minSdk 24 (Android 7.0)
- [ ] T082 [P] [US1] Configure apps/android/tsconfig.json with path aliases to shared packages
- [ ] T083 [P] [US1] Install React Native dependencies: @shopify/react-native-skia, @react-navigation/native, react-native-screens, react-native-safe-area-context
- [ ] T084 [P] [US1] Install MMKV: react-native-mmkv for fast local storage
- [ ] T085 [P] [US1] Create apps/android/src/App.tsx as root component
- [ ] T086 [P] [US1] Create apps/android/babel.config.js with module resolver for shared packages
- [ ] T087 [P] [US1] Create apps/android/.env files with environment variables (SOCKET_SERVER_URL)

### Navigation Structure

- [ ] T088 [US1] Create apps/android/src/navigation/types.ts with RootStackParamList navigation types
- [ ] T089 [US1] Create apps/android/src/navigation/AppNavigator.tsx with stack navigator (Main, HeroSelection, GameBoard, Profile, Settings screens)
- [ ] T090 [US1] Create apps/android/src/navigation/NavigationProvider.tsx wrapping NavigationContainer
- [ ] T091 [US1] Add deep linking support in apps/android/src/navigation/LinkingConfiguration.tsx for warlordchess://room/ABC123 URLs

### Home Screen (Main Menu)

- [ ] T092 [P] [US1] Create apps/android/src/screens/MainScreen.tsx with game mode options (Local Game, Online Multiplayer, Profile)
- [ ] T093 [P] [US1] Create apps/android/src/components/MainButton.tsx reusable button component
- [ ] T094 [US1] Implement navigation handlers in MainScreen.tsx for each game mode

### Hero Selection Screen

- [ ] T095 [P] [US1] Create apps/android/src/screens/HeroSelectionScreen.tsx with hero card grid
- [ ] T096 [P] [US1] Create apps/android/src/components/HeroCard.tsx displaying hero portrait, name, skill description from @warlord-chess/ui-constants
- [ ] T097 [P] [US1] Create apps/android/src/components/HeroSkillTooltip.tsx showing skill details on long-press
- [ ] T098 [US1] Implement hero selection state management with @warlord-chess/state-management in HeroSelectionScreen.tsx
- [ ] T099 [US1] Implement touch feedback and animation on hero card tap
- [ ] T100 [US1] Implement confirmation button when both heroes selected
- [ ] T101 [US1] Navigate to GameBoardScreen with selected heroes

### Game Board Rendering (React Native Skia)

- [ ] T102 [P] [US1] Create apps/android/src/components/board/SkiaBoard.tsx with @shopify/react-native-skia Canvas
- [ ] T103 [P] [US1] Create apps/android/src/components/board/BoardBackground.tsx rendering 9x10 grid with background colors
- [ ] T104 [P] [US1] Create apps/android/src/components/board/PieceLayer.tsx rendering pieces using Skia shapes (circles, text)
- [ ] T105 [P] [US1] Create apps/android/src/components/board/HighlightLayer.tsx rendering move highlights and check indicators
- [ ] T106 [P] [US1] Create apps/android/src/components/board/CoordinateLayer.tsx rendering board coordinates (optional)
- [ ] T107 [US1] Implement responsive board sizing in SkiaBoard.tsx using useWindowDimensions() for phones/tablets
- [ ] T108 [US1] Implement orientation change handling in SkiaBoard.tsx with auto-re-layout

### Touch Controls & Piece Movement

- [ ] T109 [US1] Implement touch gesture handlers in SkiaBoard.tsx using React Native GestureDetector
- [ ] T110 [US1] Implement piece selection on tap (highlight selected piece and valid moves)
- [ ] T111 [US1] Implement move validation using @warlord-chess/game-core validateMove()
- [ ] T112 [US1] Implement piece movement on tap to highlighted square with animation
- [ ] T113 [US1] Implement haptic feedback on move confirmation using react-native-haptic-feedback
- [ ] T114 [US1] Implement illegal move feedback (shake animation, sound)
- [ ] T115 [US1] Implement hotseat mode (two players share device) with turn indicator

### Hero Skills UI

- [ ] T116 [P] [US1] Create apps/android/src/components/SkillButton.tsx displaying skill icon, name, cooldown
- [ ] T117 [P] [US1] Create apps/android/src/components/SkillPanel.tsx showing available skills for current player
- [ ] T118 [US1] Implement skill activation button in SkillPanel.tsx
- [ ] T119 [US1] Integrate skill activation with @warlord-chess/game-core skillEngine
- [ ] T120 [US1] Implement skill effect animations using React Native Reanimated
- [ ] T121 [US1] Implement skill cooldown indicators and countdown
- [ ] T122 [US1] Implement skill validation (can activate, on cooldown, conditions met)

### Game Status & Controls

- [ ] T123 [P] [US1] Create apps/android/src/components/GameStatus.tsx displaying current turn, check status, move count
- [ ] T124 [P] [US1] Create apps/android/src/components/MoveHistory.tsx displaying recent moves in algebraic notation
- [ ] T125 [P] [US1] Create apps/android/src/components/GameControls.tsx with buttons (Undo, Restart, Resign, Menu)
- [ ] T126 [US1] Implement turn indicator in GameStatus.tsx (Red/Black player)
- [ ] T127 [US1] Implement check warning indicator (king highlighted, warning message)
- [ ] T128 [US1] Implement checkmate detection using @warlord-chess/game-core and show game over dialog
- [ ] T129 [US1] Implement restart game functionality with confirmation dialog
- [ ] T130 [US1] Implement undo functionality for local games

### Game Over Screen

- [ ] T131 [P] [US1] Create apps/android/src/screens/GameOverScreen.tsx displaying winner, match statistics
- [ ] T132 [US1] Implement "Play Again" button in GameOverScreen.tsx
- [ ] T133 [US1] Implement "Return to Menu" button in GameOverScreen.tsx
- [ ] T134 [US1] Implement match result recording to @warlord-chess/storage

### Audio & Feedback

- [ ] T135 [P] [US1] Create apps/android/src/utils/audioManager.ts with sound effect playback using react-native-sound
- [ ] T136 [P] [US1] Add sound effects: piece move, capture, check, checkmate, skill activation
- [ ] T137 [US1] Implement volume control using @warlord-chess/storage preferences
- [ ] T138 [US1] Implement haptic feedback integration

### Performance Optimization

- [ ] T139 [US1] Implement 60 FPS target using React Native Profiler optimizations
- [ ] T140 [US1] Implement piece rendering optimization (memoization, avoid re-renders)
- [ ] T141 [US1] Test on low-end device (target: 3GB RAM, 2GHz CPU) for performance validation
- [ ] T142 [US1] Implement frame rate capping when idle to save battery

### Testing

- [ ] T143 [P] [US1] Write unit tests for touch controls in apps/android/src/__tests__/SkiaBoard.test.tsx
- [ ] T144 [P] [US1] Write integration tests for complete game flow in apps/android/src/__tests__/localGame.test.tsx
- [ ] T145 [US1] Perform manual testing on Android emulator (API 24, 28, 33)
- [ ] T146 [US1] Perform manual testing on physical device (phone and tablet)
- [ ] T147 [US1] Verify app launches in < 3 seconds (cold start)
- [ ] T148 [US1] Verify 60 FPS during gameplay with profiler

**Checkpoint**: User Story 1 complete - Local single-player game fully functional on Android

---

## Phase 4: User Story 2 - Online Multiplayer Battles (Priority: P2)

**Goal**: Enable real-time multiplayer gameplay with Socket.IO, room management, state synchronization, and network reconnection

**Independent Test**: Two Android devices (or one Android + one Web), create room, join via room code, play complete game with < 1s move sync

### Multiplayer Integration

- [ ] T149 [P] [US2] Integrate @warlord-chess/multiplayer socketClient in apps/android/src/lib/socket.ts
- [ ] T150 [P] [US2] Configure Socket.IO connection with server URL from environment variable
- [ ] T151 [US2] Implement socket lifecycle management (connect, disconnect, reconnect) in apps/android/src/hooks/useSocket.ts
- [ ] T152 [US2] Implement reconnection logic with exponential backoff (30s timeout)
- [ ] T153 [US2] Handle app backgrounding/foregrounding with socket connection management

### Room Creation Screen

- [ ] T154 [P] [US2] Create apps/android/src/screens/CreateRoomScreen.tsx with "Create Room" button
- [ ] T155 [P] [US2] Create apps/android/src/screens/JoinRoomScreen.tsx with room code input field
- [ ] T156 [P] [US2] Create apps/android/src/components/RoomCodeDisplay.tsx showing room code with share button
- [ ] T157 [US2] Implement createRoom API call using @warlord-chess/multiplayer in CreateRoomScreen.tsx
- [ ] T158 [US2] Implement room code generation and display
- [ ] T159 [US2] Implement share functionality (copy to clipboard, share intent)

### Room Lobby Screen

- [ ] T160 [P] [US2] Create apps/android/src/screens/RoomLobbyScreen.tsx showing waiting status
- [ ] T161 [P] [US2] Create apps/android/src/components/PlayerStatusCard.tsx showing connected players
- [ ] T162 [US2] Implement socket event handlers: roomCreated, roomJoined, playerJoined, playerLeft
- [ ] T163 [US2] Implement waiting for opponent UI with loading indicator
- [ ] T164 [US2] Implement both players selected heroes → auto-start game

### Multiplayer Gameplay Synchronization

- [ ] T165 [US2] Integrate Socket.IO event listeners in GameBoardScreen for multiplayer mode
- [ ] T166 [US2] Implement gameStateUpdate socket event handler
- [ ] T167 [US2] Implement opponentMoved socket event handler with < 1s sync
- [ ] T168 [US2] Implement move synchronization using @warlord-chess/multiplayer makeMove API
- [ ] T169 [US2] Implement turn enforcement (prevent both players moving simultaneously)
- [ ] T170 [US2] Implement move rejection handling with user feedback

### Multiplayer Skills

- [ ] T171 [US2] Implement skill activation synchronization via socket
- [ ] T172 [US2] Implement skillEffect socket event handler with visual feedback
- [ ] T173 [US2] Implement skill state sync (cooldowns, active effects) between players

### Connection Status & UI

- [ ] T174 [P] [US2] Create apps/android/src/components/ConnectionStatusIndicator.tsx showing connected/reconnecting/disconnected
- [ ] T175 [US2] Implement socket connection state management in apps/android/src/hooks/useConnectionState.ts
- [ ] T176 [US2] Display connection status indicator during multiplayer games
- [ ] T177 [US2] Implement "Reconnecting..." UI during automatic reconnection attempts
- [ ] T178 [US2] Implement "Opponent Disconnected" message

### Network Reconnection

- [ ] T179 [US2] Implement automatic reconnection with 30s timeout in socket lifecycle
- [ ] T180 [US2] Implement game state persistence during disconnection in apps/android/src/utils/gamePersistence.ts
- [ ] T181 [US2] Implement game state restoration on successful reconnection
- [ ] T182 [US2] Implement "Rejoin Game" screen if reconnection succeeds after timeout
- [ ] T183 [US2] Implement graceful degradation if opponent doesn't return (abandon game)

### Player Requests (Draw, Undo, Resign)

- [ ] T184 [P] [US2] Create apps/android/src/components/DrawRequestDialog.tsx with Accept/Decline buttons
- [ ] T185 [P] [US2] Create apps/android/src/components/UndoRequestDialog.tsx with Accept/Decline buttons
- [ ] T186 [US2] Implement requestDraw socket event with UI dialog
- [ ] T187 [US2] Implement requestUndo socket event with move ID and UI dialog
- [ ] T188 [US2] Implement respondToRequest socket event (accept/decline)
- [ ] T189 [US2] Implement resign socket event with immediate game over
- [ ] T190 [US2] Implement requestResponse socket event handler

### Cross-Platform Testing

- [ ] T191 [P] [US2] Test Android vs Android multiplayer on two devices
- [ ] T192 [P] [US2] Test Android vs Web multiplayer (cross-platform compatibility)
- [ ] T193 [US2] Verify < 1s state synchronization across devices
- [ ] T194 [US2] Test network disconnection scenarios (WiFi toggle, airplane mode)
- [ ] T195 [US2] Test reconnection within 30s timeout
- [ ] T196 [US2] Test simultaneous move prevention (turn enforcement)

### Testing

- [ ] T197 [P] [US2] Write integration tests for socket events in apps/android/src/__tests__/multiplayer.test.tsx
- [ ] T198 [P] [US2] Write E2E tests with Detox for complete multiplayer flow
- [ ] T199 [US2] Perform stress testing with 10 concurrent games
- [ ] T200 [US2] Verify connection stability over 30+ minute games

**Checkpoint**: User Story 2 complete - Online multiplayer working with Web compatibility

---

## Phase 5: User Story 3 - Player Profile and Progress Tracking (Priority: P3)

**Goal**: Implement player profiles, statistics tracking, match history, achievements, and preferences with AsyncStorage persistence

**Independent Test**: Play multiple games, view profile screen showing updated stats, check match history, change settings, restart app and verify persistence

### Profile Data Management

- [ ] T201 [P] [US3] Create apps/android/src/hooks/useProfile.ts hook for profile CRUD using @warlord-chess/storage
- [ ] T202 [P] [US3] Create apps/android/src/hooks/useMatchHistory.ts hook for match history operations
- [ ] T203 [P] [US3] Create apps/android/src/hooks/useAchievements.ts hook for achievement tracking

### Profile Screen

- [ ] T204 [P] [US3] Create apps/android/src/screens/ProfileScreen.tsx displaying player info
- [ ] T205 [P] [US3] Create apps/android/src/components/StatsCard.tsx showing games played, wins, losses, win rate
- [ ] T206 [P] [US3] Create apps/android/src/components/HeroStatsGrid.tsx showing hero usage statistics
- [ ] T207 [P] [US3] Create apps/android/src/components/AchievementBadge.tsx displaying achievement icons
- [ ] T208 [US3] Implement statistics calculation (win rate, win streak, etc.)
- [ ] T209 [US3] Load and display profile data on ProfileScreen mount
- [ ] T210 [US3] Implement empty state for new profiles (first game)

### Match History

- [ ] T211 [P] [US3] Create apps/android/src/screens/MatchHistoryScreen.tsx listing past matches
- [ ] T212 [P] [US3] Create apps/android/src/components/MatchHistoryItem.tsx displaying match summary
- [ ] T213 [US3] Create apps/android/src/screens/MatchDetailScreen.tsx showing full match details
- [ ] T214 [US3] Implement match detail view (opponent, heroes, result, duration, moves)
- [ ] T215 [US3] Implement match history pagination (last 50 matches, FIFO)
- [ ] T216 [US3] Implement pull-to-refresh on MatchHistoryScreen

### Achievements System

- [ ] T217 [P] [US3] Create apps/android/src/utils/achievementManager.ts with achievement definitions and unlock logic
- [ ] T218 [P] [US3] Define all achievements in achievementManager.ts (first_win, five_wins_streak, master_tactician, etc.)
- [ ] T219 [US3] Implement achievement unlock detection after games
- [ ] T220 [P] [US3] Create apps/android/src/components/AchievementNotification.tsx showing unlock toast
- [ ] T221 [US3] Implement achievement persistence using @warlord-chess/storage
- [ ] T222 [US3] Display achievement unlock notification with animation

### Settings Screen

- [ ] T223 [P] [US3] Create apps/android/src/screens/SettingsScreen.tsx with preference options
- [ ] T224 [P] [US3] Create apps/android/src/components/LanguageSelector.tsx for Chinese/English switching
- [ ] T225 [P] [US3] Create apps/android/src/components/ThemeSelector.tsx for light/dark/auto theme
- [ ] T226 [P] [US3] Create apps/android/src/components/VolumeSlider.tsx for sound/music volume
- [ ] T227 [P] [US3] Create apps/android/src/components/FontSelector.tsx for font size adjustment
- [ ] T228 [US3] Implement preferences persistence using @warlord-chess/storage
- [ ] T229 [US3] Implement theme switching (light/dark) with immediate UI update
- [ ] T230 [US3] Implement language switching with i18n from @warlord-chess/ui-constants

### Profile Creation

- [ ] T231 [P] [US3] Create apps/android/src/screens/CreateProfileScreen.tsx for first-time users
- [ ] T232 [P] [US3] Create apps/android/src/components/DisplayNameInput.tsx with validation (1-20 chars)
- [ ] T233 [P] [US3] Create apps/android/src/components/AvatarPicker.tsx with preset avatar options
- [ ] T234 [US3] Implement profile creation on app first launch
- [ ] T235 [US3] Implement profile data validation and error handling

### Data Persistence

- [ ] T236 [US3] Integrate @warlord-chess/storage for profile persistence in all profile-related screens
- [ ] T237 [US3] Implement automatic profile save after each game
- [ ] T238 [US3] Implement preferences persistence with immediate write on change
- [ ] T239 [US3] Implement match history append (FIFO, max 50)
- [ ] T240 [US3] Verify persistence across app restarts (kill app, relaunch)

### Statistics Tracking

- [ ] T241 [P] [US3] Implement games played counter increment
- [ ] T242 [P] [US3] Implement wins/losses/draws tracking
- [ ] T243 [P] [US3] Implement win rate calculation (wins / gamesPlayed)
- [ ] T244 [P] [US3] Implement win streak tracking
- [ ] T245 [P] [US3] Implement hero-specific statistics (timesPlayed, wins per hero)
- [ ] T246 [US3] Update statistics after each game in GameOverScreen

### Testing

- [ ] T247 [P] [US3] Write unit tests for profile management in apps/android/src/__tests__/profile.test.tsx
- [ ] T248 [P] [US3] Write integration tests for achievement unlocking
- [ ] T249 [US3] Test profile persistence across app restarts
- [ ] T250 [US3] Test statistics accuracy after multiple games
- [ ] T251 [US3] Verify match history FIFO behavior (50 matches max)
- [ ] T252 [US3] Test theme switching and language switching

**Checkpoint**: User Story 3 complete - Player profiles, stats, achievements working

---

## Phase 6: User Story 4 - Offline Mode and AI Opponent (Priority: P4)

**Goal**: Implement AI opponent with 3 difficulty levels, offline capability, strategic skill usage

**Independent Test**: Launch app without internet, select "Play vs AI", choose difficulty, play complete game with AI responding in < 2s

### AI Integration

- [ ] T253 [P] [US4] Integrate @warlord-chess/ai package in apps/android/src/lib/aiClient.ts
- [ ] T254 [P] [US4] Create apps/android/src/hooks/useAI.ts hook for AI move calculation
- [ ] T255 [US4] Implement AIEngine interface calls in useAI.ts
- [ ] T256 [US4] Implement timeout handling for AI calculations (< 5s on hard)

### Difficulty Selection Screen

- [ ] T257 [P] [US4] Create apps/android/src/screens/AIDifficultyScreen.tsx with Easy/Medium/Hard options
- [ ] T258 [P] [US4] Create apps/android/src/components/DifficultyCard.tsx showing difficulty with description
- [ ] T259 [US4] Implement difficulty selection and navigation to hero selection

### AI Gameplay Loop

- [ ] T260 [US4] Implement AI move calculation after player move in GameBoardScreen.tsx
- [ ] T261 [US4] Implement AI thinking indicator (loading spinner, "AI is thinking...")
- [ ] T262 [US4] Implement AI move execution with animation
- [ ] T263 [US4] Implement AI skill activation using @warlord-chess/ai shouldActivateSkill()
- [ ] T264 [US4] Implement AI turn timing (respond within 2s on medium, 5s on hard)
- [ ] T265 [US4] Implement check/checkmate detection for AI games

### AI Difficulty Tuning

- [ ] T266 [P] [US4] Calibrate Easy difficulty AI (search depth 2, 30% random moves)
- [ ] T267 [P] [US4] Calibrate Medium difficulty AI (search depth 3, 10% error rate)
- [ ] T268 [P] [US4] Calibrate Hard difficulty AI (search depth 4, optimal moves)
- [ ] T269 [US4] Test AI win rates (target: 20% easy, 40-60% medium, 60-80% hard)
- [ ] T270 [US4] Implement skill activation strategy per difficulty

### Offline Capability

- [ ] T271 [P] [US4] Detect network connectivity using React Native NetInfo
- [ ] T272 [US4] Display offline mode indicator when no internet
- [ ] T273 [US4] Hide "Online Multiplayer" option when offline
- [ ] T274 [US4] Enable "Play vs AI" and "Local Game" when offline
- [ ] T275 [US4] Test offline gameplay (enable airplane mode, play vs AI)

### AI Performance

- [ ] T276 [US4] Optimize AI calculation speed (use Web Worker if needed)
- [ ] T277 [US4] Implement move caching for repeated positions
- [ ] T278 [US4] Test AI response time on low-end device
- [ ] T279 [US4] Implement AI thinking timer (cap calculation time)

### Testing

- [ ] T280 [P] [US4] Write unit tests for AI integration in apps/android/src/__tests__/ai.test.tsx
- [ ] T281 [P] [US4] Test AI difficulty levels (play 10 games each, verify win rates)
- [ ] T282 [US4] Test AI skill activation frequency
- [ ] T283 [US4] Test offline gameplay (airplane mode)
- [ ] T284 [US4] Verify AI move timing (< 2s medium, < 5s hard)

**Checkpoint**: User Story 4 complete - AI opponent working with offline support

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories and prepare for production

### Accessibility Features

- [ ] T285 [P] Add screen reader support (TalkBack) to all pieces using AccessibilityInfo
- [ ] T286 [P] Implement accessibility labels for all UI elements (Button, Text, Image)
- [ ] T287 [P] Add piece identification announcements (e.g., "Red Chariot at row 0, column 0")
- [ ] T288 [P] Implement high contrast mode with enhanced colors
- [ ] T289 [P] Add font size scaling support (respects system settings)
- [ ] T290 [P] Add color-blind friendly piece distinction (shapes + symbols in addition to colors)

### Internationalization (i18n)

- [ ] T291 [P] Create apps/android/src/i18n/index.ts with i18n configuration
- [ ] T292 [P] Implement language switching hook in apps/android/src/hooks/useI18n.ts
- [ ] T293 [P] Update all UI text to use translations from @warlord-chess/ui-constants
- [ ] T294 [P] Test Chinese and English language switching
- [ ] T295 [P] Verify all strings are externalized (no hardcoded Chinese/English text)

### Performance Optimization

- [ ] T296 [P] Profile app with React Native Profiler, identify bottlenecks
- [ ] T297 [P] Optimize list rendering (use FlatList with getItemLayout, memo)
- [ ] T298 [P] Optimize image loading (use fast-image, cache strategy)
- [ ] T299 [P] Reduce bundle size (proguard configuration, tree shaking)
- [ ] T300 [P] Optimize APK size (target: < 50MB)
- [ ] T301 [P] Implement memory leak detection and fixes
- [ ] T302 Test on low-end device (2GB RAM) for performance validation

### Battery Optimization

- [ ] T303 [P] Implement frame rate capping when game is idle (30 FPS instead of 60)
- [ ] T304 [P] Implement aggressive power saving in background (pause timers, reduce sync frequency)
- [ ] T305 [P] Test battery consumption (target: 3+ hours continuous gameplay)
- [ ] T306 [P] Implement wake lock for multiplayer games (prevent sleep during gameplay)

### Error Handling & Crash Reporting

- [ ] T307 [P] Integrate crash reporting (Sentry or Firebase Crashlytics)
- [ ] T308 [P] Implement global error boundary in apps/android/src/App.tsx
- [ ] T309 [P] Implement error logging for debugging
- [ ] T310 [P] Implement user-friendly error messages (no technical jargon)
- [ ] T311 [P] Test error scenarios (server unreachable, invalid room code, storage full)

### Security & Privacy

- [ ] T312 [P] Create apps/android/src/screens/PrivacyPolicyScreen.tsx with privacy policy text
- [ ] T313 [P] Implement privacy policy acceptance on first app launch
- [ ] T314 [P] Secure AsyncStorage data (encrypt sensitive data if needed)
- [ ] T315 [P] Implement certificate pinning for Socket.IO (HTTPS only)
- [ ] T316 [P] Verify compliance with Google Play data safety requirements

### App Lifecycle Management

- [ ] T317 [P] Handle app backgrounding during games (save state, pause timers)
- [ ] T318 [P] Handle app foregrounding (restore state, reconnect multiplayer)
- [ ] T319 [P] Handle orientation changes (save/restore game state)
- [ ] T320 [P] Handle configuration changes (font scale, locale)
- [ ] T321 [P] Handle force-quit during games (save state for recovery)

### Device Compatibility

- [ ] T322 [P] Test on small screen phones (4" - 5")
- [ ] T323 [P] Test on large screen tablets (10" - 12")
- [ ] T324 [P] Test on foldable devices (if available)
- [ ] T325 [P] Test on Android API 24 (minimum supported)
- [ ] T326 [P] Test on latest Android API (33+)
- [ ] T327 [P] Verify 64-bit architecture support (ARM64, x86_64)

### Deployment & Release

- [ ] T328 [P] Configure APK signing in apps/android/android/app/build.gradle
- [ ] T329 [P] Generate signed release APK
- [ ] T330 [P] Generate Android App Bundle (AAB) for Google Play
- [ ] T331 [P] Set up GitHub Actions workflow for automated builds (.github/workflows/android.yml)
- [ ] T332 [P] Configure Fastlane for Google Play deployment
- [ ] T333 [P] Prepare Google Play Store listing (screenshots, descriptions, icons)
- [ ] T334 [P] Set up versioning scheme (semantic versioning)
- [ ] T335 [P] Configure ProGuard rules for release builds

### Documentation

- [ ] T336 [P] Update README.md with Android build instructions
- [ ] T337 [P] Create apps/android/README.md with Android-specific setup
- [ ] T338 [P] Document environment variables in .env.example
- [ ] T339 [P] Create troubleshooting guide in docs/TROUBLESHOOTING.md
- [ ] T340 [P] Update quickstart.md with Android-specific sections

### Final Testing

- [ ] T341 [P] Run complete test suite: turbo run test
- [ ] T342 [P] Run Detox E2E tests: npm run test:e2e
- [ ] T343 [P] Perform manual smoke test on all user stories
- [ ] T344 [P] Perform cross-platform test (Web vs Android multiplayer)
- [ ] T345 [P] Test on 5+ different Android device models
- [ ] T346 [P] Verify all acceptance criteria from spec.md are met
- [ ] T347 [P] Measure APK size (target: < 50MB)
- [ ] T348 [P] Measure startup time (target: < 3s cold start)
- [ ] T349 [P] Measure gameplay FPS (target: 60 FPS)
- [ ] T350 [P] Perform final regression testing

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup (Phase 1) - **BLOCKS all user stories**
- **User Story 1 (Phase 3)**: Depends on Foundational (Phase 2) - **MVP, must complete first**
- **User Story 2 (Phase 4)**: Depends on Foundational (Phase 2) + User Story 1 (for gameplay integration)
- **User Story 3 (Phase 5)**: Depends on Foundational (Phase 2) - can proceed in parallel with US1/US2
- **User Story 4 (Phase 6)**: Depends on Foundational (Phase 2) + User Story 1 (for gameplay)
- **Polish (Phase 7)**: Depends on all user stories being complete

### User Story Dependencies

- **User Story 1 (Local Game - P1)**: Independent core gameplay - **NO dependencies on other stories**
- **User Story 2 (Multiplayer - P2)**: Depends on User Story 1 (builds on local gameplay)
- **User Story 3 (Profiles - P3)**: Independent data layer - **NO dependencies on US1/US2**
- **User Story 4 (AI Opponent - P4)**: Depends on User Story 1 (uses same gameplay UI)

### Parallel Execution Strategy

**Phase 2 (Foundational)**: After Setup completes, all shared packages can be extracted in parallel by different developers:
- Developer A: game-core, state-management
- Developer B: multiplayer, storage
- Developer C: ui-constants, ai

**Phase 3-6 (User Stories)**: After Foundational completes:
- **Sequential** (1 person): US1 → US2 → US3 → US4 (MVP-first approach)
- **Parallel** (2+ people):
  - Developer A: US1 (Local Game) - MVP
  - Developer B: US3 (Profiles) - Can run in parallel with US1
  - Once US1 completes: Developer A → US2 (Multiplayer), Developer B → US4 (AI)

### Within Each User Story

- Tests (if included) MUST be written before implementation
- Models/Types before components
- Shared packages before app code
- Foundation components before feature components
- Core implementation before polish/optimization

### Critical Path

**MVP (User Story 1)**: T001-T079 (Setup+Foundational) → T080-T148 (US1) → **Deploy MVP**

**Full Release**: MVP → T149-T200 (US2) → T201-T252 (US3) → T253-T284 (US4) → T285-T350 (Polish)

---

## Parallel Example: Foundational Phase (Phase 2)

```bash
# After Setup (Phase 1) completes, launch all shared package extractions in parallel:

# Terminal 1: Developer A
Task T016: "Create packages/game-core/src/types/ with shared TypeScript types"
Task T017: "Extract src/lib/gameManager.ts to packages/game-core/src/gameManager.ts"

# Terminal 2: Developer B
Task T027: "Create packages/multiplayer/src/types/ with multiplayer types"
Task T028: "Extract src/lib/multiplayer/socketClient.ts to packages/multiplayer/src/socketClient.ts"

# Terminal 3: Developer C
Task T042: "Extract src/lib/heroes.ts to packages/ui-constants/src/heroes.ts"
Task T043: "Create packages/ui-constants/src/colors.ts with color schemes"
```

---

## Parallel Example: User Story 3 (Profiles)

```bash
# After Foundational (Phase 2) completes, launch all Profile tasks in parallel:

Task T204: "Create apps/android/src/screens/ProfileScreen.tsx"
Task T205: "Create apps/android/src/components/StatsCard.tsx"
Task T206: "Create apps/android/src/components/HeroStatsGrid.tsx"
Task T207: "Create apps/android/src/components/AchievementBadge.tsx"
Task T211: "Create apps/android/src/screens/MatchHistoryScreen.tsx"
Task T212: "Create apps/android/src/components/MatchHistoryItem.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

**Timeline**: Weeks 1-7 (Setup + Foundational + US1)

1. ✅ Complete Phase 1: Setup (T001-T015) - Week 1
2. ✅ Complete Phase 2: Foundational (T016-T079) - Weeks 1-2
3. ✅ Complete Phase 3: User Story 1 (T080-T148) - Weeks 3-7
4. **STOP and VALIDATE**: Test User Story 1 independently on Android device
5. **MVP COMPLETE**: Local single-player game ready for testing/demo

**Deliverable**: Working Android app with local gameplay (hotseat mode)

### Incremental Delivery

**Timeline**: Weeks 1-14 (All user stories + polish)

1. ✅ Setup + Foundational (T001-T079) → Foundation ready
2. ✅ Add User Story 1 (T080-T148) → Test independently → **MVP Milestone** (Week 7)
3. ✅ Add User Story 2 (T149-T200) → Test independently → Multiplayer Milestone (Week 9)
4. ✅ Add User Story 3 (T201-T252) → Test independently → Profiles Milestone (Week 11)
5. ✅ Add User Story 4 (T253-T284) → Test independently → AI Milestone (Week 11)
6. ✅ Polish Phase (T285-T350) → Production ready (Weeks 12-14)

**Each story adds value without breaking previous stories**

### Parallel Team Strategy

**With 3 developers after Foundational phase**:

1. **Weeks 3-7**:
   - Developer A: User Story 1 (Local Game) - Primary, builds core gameplay
   - Developer B: User Story 3 (Profiles) - Independent data layer
   - Developer C: Package polish, testing, documentation

2. **Weeks 8-9**:
   - Developer A: User Story 2 (Multiplayer) - Builds on US1
   - Developer B: User Story 4 (AI) - Builds on US1
   - Developer C: Integration testing, bug fixes

3. **Weeks 10-14**:
   - All: Polish, testing, deployment preparation

---

## Notes

- **[P] tasks**: Different files/packages, can run in parallel with no conflicts
- **[Story] labels**: Map task to user story for traceability (US1-US4)
- **Independent stories**: US1 (MVP), US3 (Profiles) can proceed in parallel after Foundational
- **Dependent stories**: US2 (Multiplayer), US4 (AI) depend on US1 completing
- **Shared packages**: Blocking prerequisites - MUST complete before any user story
- **Web compatibility**: All shared packages maintain compatibility with existing Web app
- **Commit frequently**: After each task or logical group of tasks
- **Test at checkpoints**: Each user story should be independently testable after completion

**Avoid**:
- ❌ Starting user stories before Foundational phase completes
- ❌ Mixing user story tasks (keep phases clearly separated)
- ❌ Implementing later stories before earlier stories (follow priority order P1→P2→P3→P4)
- ❌ Skipping independent testing at checkpoints

**Total Task Count**: 350 tasks
- **Setup**: 15 tasks
- **Foundational**: 65 tasks
- **User Story 1 (MVP)**: 69 tasks
- **User Story 2**: 52 tasks
- **User Story 3**: 52 tasks
- **User Story 4**: 32 tasks
- **Polish**: 65 tasks

**Parallel Opportunities**: 180+ tasks marked [P] can run in parallel with proper team coordination

---

**Generated**: 2026-01-12
**Status**: ✅ Ready for implementation
**Next Step**: Begin Phase 1 (Setup), then Phase 2 (Foundational), then User Story 1 (MVP)
