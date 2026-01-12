/**
 * Warlord Chess - Android App Root Component
 *
 * Entry point for React Native application
 * Provides navigation context and theme
 */

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GameProvider } from './hooks/useGame';
import HomeScreen from './screens/HomeScreen';
import GameScreen from './screens/GameScreen';
import { colors } from './styles/colors';

export type RootStackParamList = {
  Home: undefined;
  Game: { gameId?: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <GameProvider>
        <NavigationContainer>
          <StatusBar style="light" />
          <Stack.Navigator
            initialRouteName="Home"
            screenOptions={{
              headerStyle: {
                backgroundColor: colors.primary,
              },
              headerTintColor: colors.white,
              headerTitleStyle: {
                fontWeight: 'bold',
              },
            }}
          >
            <Stack.Screen
              name="Home"
              component={HomeScreen}
              options={{ title: '楚汉棋战' }}
            />
            <Stack.Screen
              name="Game"
              component={GameScreen}
              options={{ title: '对局中' }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </GameProvider>
    </SafeAreaProvider>
  );
}
