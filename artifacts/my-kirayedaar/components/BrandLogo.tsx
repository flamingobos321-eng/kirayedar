import React from "react";
import { Image, StyleProp, View, ViewStyle } from "react-native";

const MARK = require("@/assets/images/brand-mark.png");
const RATIO = 563 / 526;

type Props = {
  height: number;
  style?: StyleProp<ViewStyle>;
};

export function BrandLogo({ height, style }: Props) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="My Kirayedar logo" style={style}>
      <Image source={MARK} resizeMode="contain" style={{ height, width: height * RATIO }} />
    </View>
  );
}
