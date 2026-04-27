import AsyncStorage from "@react-native-async-storage/async-storage";

const INSTALL_ID_KEY = "purelock_install_id";

function createInstallId(): string {
  return `install_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function getOrCreateInstallId(): Promise<string> {
  const existing = await AsyncStorage.getItem(INSTALL_ID_KEY);

  if (existing) {
    return existing;
  }

  const created = createInstallId();
  await AsyncStorage.setItem(INSTALL_ID_KEY, created);
  return created;
}
