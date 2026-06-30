import { Platform, View, useWindowDimensions } from 'react-native';
import type { ViewStyle } from 'react-native';
import { DESKTOP_BREAKPOINT, DESKTOP_MAX_WIDTH } from '@/lib/design';

export function DesktopContainer({
  children,
  maxWidth = DESKTOP_MAX_WIDTH,
  style,
}: {
  children: React.ReactNode;
  maxWidth?: number;
  style?: ViewStyle;
}) {
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= DESKTOP_BREAKPOINT;

  if (!isWide) {
    return <View style={style}>{children}</View>;
  }

  // Propagate flex to the outer centering shell so flex:1 usage fills height correctly
  const outerStyle: ViewStyle = { width: '100%', alignItems: 'center' };
  if (style?.flex !== undefined) outerStyle.flex = style.flex;

  return (
    <View style={outerStyle}>
      <View style={[{ width: '100%', maxWidth }, style]}>
        {children}
      </View>
    </View>
  );
}
