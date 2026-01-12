/**
 * Game Screen - Main Gameplay Screen
 *
 * Contains the chess board, piece rendering, and game controls
 * Integrates with @warlord-chess/game-core for game logic
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Dimensions,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../App';
import { useGame } from '../hooks/useGame';
import ChessBoard from '../components/ChessBoard';
import { colors } from '../styles/colors';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Game'>;
type GameRouteProp = RouteProp<RootStackParamList, 'Game'>;

export default function GameScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<GameRouteProp>();
  const { gameId } = route.params;
  const { gameState, initializeGame, resetGame, selectPiece, movePiece } = useGame();

  // Calculate board size
  const { width } = Dimensions.get('window');
  const boardHeight = width * (10 / 9); // Maintain 9:10 aspect ratio

  const [selectedCell, setSelectedCell] = useState<{ x: number; y: number } | null>(null);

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
    setSelectedCell(null);
  };

  const handleBoardTouch = (x: number, y: number) => {
    if (!gameState) return;

    // Find piece at position
    const piece = gameState.board.getPiece({ x, y });

    if (selectedCell) {
      // Try to move selected piece to this cell
      const fromPiece = gameState.board.getPiece(selectedCell);
      if (fromPiece) {
        const moved = movePiece(selectedCell, { x, y });
        if (moved) {
          setSelectedCell(null);
          selectPiece(null);
          return;
        }
      }
    }

    // Select this piece
    if (piece) {
      setSelectedCell({ x, y });
      selectPiece(piece);
    } else {
      setSelectedCell(null);
      selectPiece(null);
    }
  };

  const currentPlayerText = gameState
    ? gameState.currentPlayer === 'red'
      ? '红方回合'
      : '黑方回合'
    : '加载中...';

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
        <ChessBoard
          width={width}
          height={boardHeight}
        />
      </View>

      <View style={styles.footer}>
        <Text style={styles.statusText}>
          {currentPlayerText}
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

