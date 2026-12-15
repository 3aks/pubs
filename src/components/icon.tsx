import { SymbolView } from 'expo-symbols';

/** One name for iOS SF Symbols, one for Material Symbols (Android and web). Decorative only. */
export function Icon({
  ios,
  material,
  size = 22,
  color,
}: {
  ios: string;
  material: string;
  size?: number;
  color: string;
}) {
  return (
    <SymbolView
      // SF Symbol and Material names are typed as literal unions; ours are checked by eye.
      name={{ ios, android: material, web: material } as never}
      size={size}
      tintColor={color}
      aria-hidden
    />
  );
}
