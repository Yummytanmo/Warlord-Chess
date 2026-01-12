/**
 * Game Screen - Main Gameplay Screen
 *
 * Contains the chess board, piece rendering, and game controls
 * Integrates with @warlord-chess/game-core for game logic
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../App';
import { useGame } from '../hooks/useGame';
import { colors } from '../styles/colors';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Game'>;
type GameRouteProp = RouteProp<RootStackParamList, 'Game'>;

export default function GameScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<GameRouteProp>();
  const { gameId } = route.params;
  const { gameState, initializeGame, resetGame } = useGame();

  React.useEffect(() => {
    // Initialize game when screen loads
    initializeGame();

    return () => {
      // Cleanup when leaving screen
      resetGame();
    };
  }, [initializeGame, resetGame]);

  const handleBack = () => {
    navigation.goBack();
  };

  const handleReset = () => {
    resetGame();
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
          <Text style={styles.backButtonText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>
          {gameId === 'local' ? '本地对战' : '在线对战'}
        </Text>
        <TouchableOpacity onPress={handleReset} style={styles.resetButton}>
          <Text style={styles.resetButtonText}>重置</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {/* TODO: Implement Skia board rendering in Phase 3 */}
        <View style={styles.placeholderBoard}>
          <Text style={styles.placeholderText}>
            棋盘渲染即将推出
          </Text>
          <Text style={styles.placeholderSubtext}>
            Chess board rendering coming soon
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.statusText}>
          {gameState ? `回合: ${gameState.currentPlayer === 'red' ? '红方' : '黑方'}` : '加载中...'}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: colors.primary,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.secondary,
  },
  resetButton: {
    padding: 8,
  },
  resetButtonText: {
    fontSize: 16,
    color: colors.primary,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  placeholderBoard: {
    width: '100%',
    aspectRatio: 9 / 10,
    backgroundColor: colors.boardLight,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.boardDark,
  },
  placeholderText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.secondary,
    marginBottom: 8,
  },
  placeholderSubtext: {
    fontSize: 16,
    color: colors.gray,
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    alignItems: 'center',
  },
  statusText: {
    fontSize: 16,
    color: colors.secondary,
  },
});
