/** Dosyayı kullanıcıya verir: tablette paylaş menüsüyle (WhatsApp, e-posta, Drive…), tarayıcıda indirme olarak. */
export async function saveFile(name: string, blob: Blob): Promise<void> {
  const { shareFile } = await import('./native');
  if (await shareFile(name, blob)) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
