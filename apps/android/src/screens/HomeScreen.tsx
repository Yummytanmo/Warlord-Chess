/**
 * Home Screen - Main Menu
 *
 * First screen users see when launching the app
 * Provides options to start local game or join online game
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../App';
import { colors } from '../styles/colors';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Home'>;

export default function HomeScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp>();

  const startLocalGame = () => {
    // Navigate to game screen with local mode
    navigation.navigate('Game', { gameId: 'local' });
  };

  // TODO: Add online game option in future phases
  // const joinOnlineGame = () => { ... };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>楚汉棋战</Text>
        <Text style={styles.subtitle}>Warlord Chess</Text>

        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={startLocalGame}
          >
            <Text style={styles.primaryButtonText}>开始游戏</Text>
            <Text style={styles.primaryButtonSubtext}>
              Start Local Game
            </Text>
          </TouchableOpacity>

          {/* TODO: Add online game button in Phase 4 */}
          {/* <TouchableOpacity
            style={styles.secondaryButton}
            onPress={joinOnlineGame}
          >
            <Text style={styles.secondaryButtonText}>在线对战</Text>
            <Text style={styles.secondaryButtonSubtext}>
              Online Multiplayer
            </Text>
          </TouchableOpacity> */}
        </View>

        <View style={styles.infoContainer}>
          <Text style={styles.infoText}>
            策略战争卡牌游戏
          </Text>
          <Text style={styles.infoSubtext}>
            Strategic Card-Based Chess Game
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 42,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 18,
    color: colors.secondary,
    marginBottom: 60,
  },
  buttonContainer: {
    width: '100%',
    gap: 20,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    paddingVertical: 24,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 4,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  primaryButtonText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.white,
    marginBottom: 4,
  },
  primaryButtonSubtext: {
    fontSize: 14,
    color: colors.white,
    opacity: 0.9,
  },
  secondaryButton: {
    backgroundColor: colors.secondary,
    paddingVertical: 24,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.secondary,
  },
  secondaryButtonText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.white,
    marginBottom: 4,
  },
  secondaryButtonSubtext: {
    fontSize: 14,
    color: colors.white,
    opacity: 0.9,
  },
  infoContainer: {
    marginTop: 80,
    alignItems: 'center',
  },
  infoText: {
    fontSize: 16,
    color: colors.gray,
    marginBottom: 4,
  },
  infoSubtext: {
    fontSize: 14,
    color: colors.lightGray,
  },
});
