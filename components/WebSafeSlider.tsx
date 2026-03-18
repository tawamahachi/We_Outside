import React from 'react';
import { Platform, View } from 'react-native';
import Slider, { type SliderProps } from '@react-native-community/slider';

export function WebSafeSlider(props: SliderProps) {
  if (Platform.OS !== 'web') {
    return <Slider {...props} />;
  }

  const {
    value,
    minimumValue = 0,
    maximumValue = 1,
    step,
    onValueChange,
    onSlidingComplete,
    style,
    minimumTrackTintColor,
    thumbTintColor,
  } = props;

  const numericValue = typeof value === 'number' ? value : minimumValue;

  return (
    <View style={style as any}>
      <input
        type="range"
        min={minimumValue}
        max={maximumValue}
        step={step ?? 'any'}
        value={numericValue}
        onChange={(e) => {
          const next = Number(e.currentTarget.value);
          onValueChange?.(next);
        }}
        onMouseUp={(e) => {
          const next = Number((e.currentTarget as HTMLInputElement).value);
          onSlidingComplete?.(next);
        }}
        style={{
          width: '100%',
          accentColor: (minimumTrackTintColor as string) ?? (thumbTintColor as string) ?? '#000',
          background: 'transparent',
        }}
      />
    </View>
  );
}
