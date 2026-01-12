# Local Storage Contract

**Version**: 1.0.0
**Last Updated**: 2026-01-12
**Platforms**: Web (localStorage), Android (AsyncStorage/MMKV)

## Overview

This document defines the local storage schema and operations for persisting player data across app sessions. Both Web and Android platforms use the same schema with platform-specific storage backends.

---

## Storage Keys

### Key Namespace Convention

All keys use the `@warlord_chess:` prefix to avoid conflicts with other apps.

```typescript
const STORAGE_PREFIX = '@warlord_chess:';

const STORAGE_KEYS = {
  PLAYER_PROFILE: `${STORAGE_PREFIX}profile`,
  MATCH_HISTORY: `${STORAGE_PREFIX}history`,
  PREFERENCES: `${STORAGE_PREFIX}preferences`,
  ACHIEVEMENTS: `${STORAGE_PREFIX}achievements`,
  CURRENT_GAME: `${STORAGE_PREFIX}current_game`,
  VERSION: `${STORAGE_PREFIX}version`,
} as const;
```

---

## Schemas

### 1. Player Profile

**Key**: `@warlord_chess:profile`

**Type**:
```typescript
interface PlayerProfile {
  // Identity
  playerId: string;
  displayName: string;
  avatar: AvatarOption;
  createdAt: string;  // ISO 8601 date string

  // Statistics
  stats: {
    gamesPlayed: number;
    wins: number;
    losses: number;
    draws: number;
    winRate: number;
    winStreak: number;
    longestWinStreak: number;
  };

  // Hero Statistics
  heroStats: Record<HeroId, HeroStats>;

  // Achievements
  achievements: Achievement[];

  // Preferences
  preferences: PlayerPreferences;

  // Match History (max 50)
  matchHistory: MatchRecord[];
}
```

**Operations**:
```typescript
// Get profile (returns null if not exists)
async function getProfile(): Promise<PlayerProfile | null>

// Save profile
async function saveProfile(profile: PlayerProfile): Promise<void>

// Update profile stats
async function updateStats(stats: Partial<PlayerProfile['stats']>): Promise<void>

// Add match to history (FIFO, max 50)
async function addMatchToHistory(match: MatchRecord): Promise<void>
```

**Default Value**: `null` (profile not created until first game)

---

### 2. Match History

**Key**: `@warlord_chess:history`

**Type**:
```typescript
interface MatchRecord {
  matchId: string;
  timestamp: string;  // ISO 8601
  players: {
    red: { playerId: string; displayName: string; heroId: HeroId };
    black: { playerId: string; displayName: string; heroId: HeroId };
  };
  outcome: MatchOutcome;
  stats: {
    duration: number;
    moveCount: number;
    resignation: boolean;
    timeout: boolean;
  };
  mode: 'local' | 'online' | 'ai';
  aiDifficulty?: 'easy' | 'medium' | 'hard';
}

type MatchOutcome =
  | { winner: 'red'; reason: 'checkmate' | 'resignation' | 'timeout' }
  | { winner: 'black'; reason: 'checkmate' | 'resignation' | 'timeout' }
  | { winner: 'draw'; reason: 'stalemate' | 'agreement' | 'repetition' };
```

**Operations**:
```typescript
// Get all matches
async function getMatchHistory(): Promise<MatchRecord[]>

// Add match (removes oldest if > 50)
async function addMatch(match: MatchRecord): Promise<void>

// Clear all history
async function clearMatchHistory(): Promise<void>

// Get match by ID
async function getMatchById(matchId: string): Promise<MatchRecord | null>
```

**Constraints**:
- Maximum 50 records (FIFO)
- Sorted by timestamp descending (newest first)
- Automatic pruning when adding 51st record

---

### 3. Preferences

**Key**: `@warlord_chess:preferences`

**Type**:
```typescript
interface PlayerPreferences {
  language: 'zh-CN' | 'en-US';
  theme: 'light' | 'dark' | 'auto';
  soundEnabled: boolean;
  musicEnabled: boolean;
  soundVolume: number;      // 0-100
  musicVolume: number;      // 0-100
  hapticFeedback: boolean;
  fontSize: 'small' | 'medium' | 'large';
  highContrast: boolean;
}
```

**Operations**:
```typescript
// Get preferences (returns defaults if not set)
async function getPreferences(): Promise<PlayerPreferences>

// Save preferences
async function savePreferences(prefs: PlayerPreferences): Promise<void>

// Update single preference
async function updatePreference<K extends keyof PlayerPreferences>(
  key: K,
  value: PlayerPreferences[K]
): Promise<void>
```

**Default Value**:
```typescript
const DEFAULT_PREFERENCES: PlayerPreferences = {
  language: 'zh-CN',
  theme: 'auto',
  soundEnabled: true,
  musicEnabled: true,
  soundVolume: 80,
  musicVolume: 60,
  hapticFeedback: true,
  fontSize: 'medium',
  highContrast: false,
};
```

---

### 4. Achievements

**Key**: `@warlord_chess:achievements`

**Type**:
```typescript
interface Achievement {
  achievementId: string;
  title: string;
  description: string;
  unlockedAt: string;  // ISO 8601
  icon: string;
}

interface AchievementStorage {
  unlocked: string[];  // Achievement IDs
  metadata: Record<string, Achievement>;  // Full achievement data
}
```

**Operations**:
```typescript
// Get all achievements
async function getAchievements(): Promise<AchievementStorage>

// Unlock achievement
async function unlockAchievement(
  achievementId: string,
  achievement: Achievement
): Promise<void>

// Check if achievement is unlocked
async function isAchievementUnlocked(
  achievementId: string
): Promise<boolean>
```

**Achievement IDs**:
```typescript
const ACHIEVEMENT_IDS = {
  FIRST_WIN: 'first_win',
  FIVE_WINS_STREAK: 'five_wins_streak',
  MASTER_TACTICIAN: 'master_tactician',  // Win with skill combo
  SPEED_DEMON: 'speed_demon',            // Win in < 50 moves
  HERO_MASTER_XIANGYU: 'hero_master_xiangyu',
  HERO_MASTER_LIUBANG: 'hero_master_liubang',
  HERO_MASTER_HANXIN: 'hero_master_hanxin',
  HERO_MASTER_XIAOHE: 'hero_master_xiaohe',
  HERO_MASTER_ZHANGLIANG: 'hero_master_zhangliang',
  HERO_MASTER_FANKUI: 'hero_master_fankui',
  PERFECT_GAME: 'perfect_game',          // Win without losing pieces
  COMEBANG_KING: 'comeback_king',        // Win after being down 5+ pieces
} as const;
```

---

### 5. Current Game (In-Progress)

**Key**: `@warlord_chess:current_game`

**Type**:
```typescript
interface CurrentGame {
  gameId: string;
  mode: 'local' | 'online' | 'ai';
  gameState: GameState;
  startedAt: string;
  lastSavedAt: string;
}
```

**Operations**:
```typescript
// Save current game state
async function saveCurrentGame(game: CurrentGame): Promise<void>

// Load current game (returns null if no game in progress)
async function loadCurrentGame(): Promise<CurrentGame | null>

// Clear current game (after game ends)
async function clearCurrentGame(): Promise<void>
```

**Use Cases**:
- App backgrounding → Save game state
- App crash → Restore game on restart
- Network disconnect → Save for reconnection

---

### 6. Version

**Key**: `@warlord_chess:version`

**Type**:
```typescript
interface StorageVersion {
  version: string;        // e.g., "1.0.0"
  migratedAt: string;     // ISO 8601
  platform: 'web' | 'android';
}
```

**Operations**:
```typescript
// Get storage version
async function getVersion(): Promise<StorageVersion | null>

// Set version (after migration)
async function setVersion(version: string): Promise<void>
```

**Purpose**:
- Track data schema version
- Trigger migrations when app updates
- Detect legacy data formats

---

## Storage Operations

### Platform Abstraction Layer

```typescript
// packages/storage/src/storage.ts

interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  clear(): Promise<void>;
  getAllKeys(): Promise<string[]>;
}

// Web implementation (localStorage)
class WebStorageAdapter implements StorageAdapter {
  async getItem(key: string): Promise<string | null> {
    return localStorage.getItem(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    localStorage.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    localStorage.removeItem(key);
  }

  async clear(): Promise<void> {
    localStorage.clear();
  }

  async getAllKeys(): Promise<string[]> {
    return Object.keys(localStorage);
  }
}

// Android implementation (MMKV)
import { MMKV } from 'react-native-mmkv';

class AndroidStorageAdapter implements StorageAdapter {
  private storage = new MMKV();

  async getItem(key: string): Promise<string | null> {
    return this.storage.getString(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.storage.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.storage.delete(key);
  }

  async clear(): Promise<void> {
    this.storage.clearAll();
  }

  async getAllKeys(): Promise<string[]> {
    return this.storage.getAllKeys();
  }
}

// Unified storage interface
export const storage = Platform.OS === 'web'
  ? new WebStorageAdapter()
  : new AndroidStorageAdapter();
```

---

## Type-Safe Wrappers

### getProfile()

```typescript
async function getProfile(): Promise<PlayerProfile | null> {
  const data = await storage.getItem(STORAGE_KEYS.PLAYER_PROFILE);
  if (!data) return null;

  try {
    const profile = JSON.parse(data) as PlayerProfile;
    return validateProfile(profile);
  } catch (error) {
    console.error('Failed to parse profile:', error);
    return null;
  }
}

function validateProfile(profile: unknown): PlayerProfile {
  // Zod or manual validation
  // Returns validated profile or throws
  return profile as PlayerProfile;
}
```

### saveProfile()

```typescript
async function saveProfile(profile: PlayerProfile): Promise<void> {
  const validated = validateProfile(profile);
  const data = JSON.stringify(validated);
  await storage.setItem(STORAGE_KEYS.PLAYER_PROFILE, data);
}
```

### addMatchToHistory()

```typescript
async function addMatchToHistory(match: MatchRecord): Promise<void> {
  const history = await getMatchHistory();

  // Add new match to beginning
  const updated = [match, ...history];

  // Keep only last 50
  const trimmed = updated.slice(0, 50);

  const data = JSON.stringify(trimmed);
  await storage.setItem(STORAGE_KEYS.MATCH_HISTORY, data);
}
```

---

## Migration Strategy

### Version Detection

```typescript
async function migrateStorage(): Promise<void> {
  const versionData = await getVersion();

  if (!versionData) {
    // First install
    await setVersion('1.0.0');
    return;
  }

  const currentVersion = versionData.version;

  // Run migrations
  if (currentVersion === '0.9.0') {
    await migrate_v090_to_v100();
    await setVersion('1.0.0');
  }
}

async function migrate_v090_to_v100(): Promise<void> {
  // Example migration: Add new fields
  const profile = await getProfile();
  if (profile) {
    profile.preferences.hapticFeedback = true;  // New field
    profile.preferences.highContrast = false;   // New field
    await saveProfile(profile);
  }
}
```

---

## Performance Optimizations

### Debounced Writes

```typescript
import { debounce } from 'lodash-es';

// Debounce profile updates (500ms)
const debouncedSaveProfile = debounce(async (profile: PlayerProfile) => {
  await saveProfile(profile);
}, 500);

// Usage
debouncedSaveProfile(updatedProfile);
```

### Batch Operations

```typescript
// Batch multiple writes
async function batchUpdate(
  updates: Array<{ key: string; value: string }>
): Promise<void> {
  await Promise.all(
    updates.map(({ key, value }) => storage.setItem(key, value))
  );
}
```

---

## Error Handling

### Storage Quota Exceeded

```typescript
async function safeSetItem(key: string, value: string): Promise<boolean> {
  try {
    await storage.setItem(key, value);
    return true;
  } catch (error) {
    if (isQuotaExceededError(error)) {
      // Handle quota exceeded
      await clearOldCache();  // Remove old data
      return false;
    }
    throw error;
  }
}

function isQuotaExceededError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' ||
     error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  );
}
```

---

## Testing

### Mock Storage for Tests

```typescript
class MockStorageAdapter implements StorageAdapter {
  private store = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.store.delete(key);
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  async getAllKeys(): Promise<string[]> {
    return Array.from(this.store.keys());
  }
}

// Use in tests
const mockStorage = new MockStorageAdapter();
```

---

## Security Considerations

### Sensitive Data

- **No passwords stored locally** (use server-side authentication)
- **No personal identifiable information (PII)** beyond display name
- **Session IDs** are temporary, not persisted

### Data Sanitization

```typescript
function sanitizeProfile(profile: PlayerProfile): PlayerProfile {
  // Remove sensitive fields before storage
  const { sessionId, ...safeProfile } = profile;
  return safeProfile;
}
```

---

## Backup & Restore

### Export Data

```typescript
async function exportData(): Promise<string> {
  const profile = await getProfile();
  const history = await getMatchHistory();
  const preferences = await getPreferences();

  return JSON.stringify({
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    profile,
    history,
    preferences,
  });
}
```

### Import Data

```typescript
async function importData(json: string): Promise<boolean> {
  try {
    const data = JSON.parse(json);

    // Validate version compatibility
    if (data.version !== '1.0.0') {
      throw new Error('Incompatible version');
    }

    // Restore data
    if (data.profile) await saveProfile(data.profile);
    if (data.history) {
      await storage.setItem(
        STORAGE_KEYS.MATCH_HISTORY,
        JSON.stringify(data.history)
      );
    }
    if (data.preferences) {
      await savePreferences(data.preferences);
    }

    return true;
  } catch (error) {
    console.error('Import failed:', error);
    return false;
  }
}
```

---

## Next Steps

1. ✅ Storage contract defined
2. 📋 Implement storage adapter in `packages/storage/`
3. 📋 Add validation functions
4. 📋 Implement migration logic
5. ⏳ Write unit tests
6. ⏳ Implement in Android app

---

**Document Version**: 1.0
**Last Updated**: 2026-01-12
**Status**: ✅ Complete
