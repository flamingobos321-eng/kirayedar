import { Platform } from "react-native";

/** No permanent in-app copy; user controls the explicitly exported copy. */
export async function savePrivateExport(blob: Blob) {
  const name = `my-kiraydar-private-${Date.now()}.tar.gz`;
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  const { File, Paths } = await import("expo-file-system");
  const Sharing = await import("expo-sharing");
  if (!await Sharing.isAvailableAsync()) throw new Error("Secure file sharing is unavailable on this device.");
  const file = new File(Paths.cache, name);
  try {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not prepare private export."));
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.readAsDataURL(blob);
    });
    const binary = atob(base64);
    file.create();
    file.write(Uint8Array.from(binary, c => c.charCodeAt(0)));
    await Sharing.shareAsync(file.uri, { mimeType: "application/gzip", dialogTitle: "Save private tenancy export" });
  } finally { if (file.exists) file.delete(); }
}
