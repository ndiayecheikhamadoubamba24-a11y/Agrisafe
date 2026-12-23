import * as Location from 'expo-location';

/**
 * Position ponctuelle, arrondie à environ 100 m, au moment d'enregistrer. Facultative : un refus, un GPS
 * éteint ou lent ne bloque jamais la déclaration.
 */
export async function currentPlace(): Promise<{ lat: number; lng: number } | undefined> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return undefined;
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
    const position = await Location.getLastKnownPositionAsync({ maxAge: 3_600_000, requiredAccuracy: 1000 })
      ?? await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), timeout]);
    if (!position) return undefined;
    const round = (n: number) => Math.round(n * 1000) / 1000;
    return { lat: round(position.coords.latitude), lng: round(position.coords.longitude) };
  } catch {
    return undefined;
  }
}
