/**
 * Touch Handler Component
 *
 * Handles touch events on the chess board for piece selection and movement
 */

import React from 'react';
import { TouchableWithoutFeedback, View } from 'react-native';

interface TouchHandlerProps {
  onCellTouch: (x: number, y: number) => void;
  children: React.ReactNode;
}

export function TouchHandler({ onCellTouch, children }: TouchHandlerProps): React.JSX.Element {
  return (
    <TouchableWithoutFeedback
      onPress={(e) => {
        const { locationX, locationY } = e.nativeEvent;
        // Calculate cell from touch position
        // This will be implemented based on the actual canvas size
        // For now, pass through to parent
      }}
    >
      <View style={{ flex: 1 }}>
        {children}
      </View>
    </TouchableWithoutFeedback>
  );
}
