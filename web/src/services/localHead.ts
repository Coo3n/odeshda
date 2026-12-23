// Supergeil and the FLUX scripts export self-contained binary glTF files. Read just the
// header and description before handing a file to the studio's model loader.
const GLTF = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;
const HEAD_MESHES = new Set(['SupergeilPhotorealHead', 'Portrait', 'Front-matched head', 'Front-matched head and curls']);

export async function isLocalHead(file: Blob): Promise<boolean> {
  if (file.size < 28 || file.size > 128 * 1024 * 1024) return false;
  try {
    const header = new DataView(await file.slice(0, 20).arrayBuffer());
    if (header.getUint32(0, true) !== GLTF || header.getUint32(4, true) !== 2 ||
        header.getUint32(8, true) !== file.size || header.getUint32(16, true) !== JSON_CHUNK) return false;
    const length = header.getUint32(12, true);
    if (!length || length % 4 || length > 1024 * 1024 || length + 28 >= file.size) return false;
    const chunk = new DataView(await file.slice(20 + length, 28 + length).arrayBuffer());
    const bytes = chunk.getUint32(0, true);
    if (chunk.getUint32(4, true) !== BINARY_CHUNK || bytes + length + 28 !== file.size) return false;

    const data = JSON.parse(await file.slice(20, 20 + length).text(), (key, value) => {
      // The studio must never resolve another file or remote texture for this preview.
      if (key === 'uri') throw new Error('Unsupported asset');
      // The FLUX texture has its lighting baked in. This empty marker needs no other resources.
      if (key === 'extensions' && JSON.stringify(value) !== '{"KHR_materials_unlit":{}}') {
        throw new Error('Unsupported extension');
      }
      return value;
    });
    const size = data.buffers[0].byteLength;
    if (data.asset.version !== '2.0' || data.buffers.length !== 1 || !Number.isInteger(size) ||
        size > bytes || size < bytes - 3 || !data.images.length) return false;
    if (!data.bufferViews.every(({ buffer, byteOffset = 0, byteLength }: {
      buffer: number; byteOffset?: number; byteLength: number;
    }) => buffer === 0 && byteOffset >= 0 && byteLength > 0 && byteOffset + byteLength <= size)) return false;
    if (!data.images.every((image: { bufferView: number }) => Number.isInteger(image.bufferView) &&
      data.bufferViews[image.bufferView]?.buffer === 0)) return false;
    type Mesh = { name: string; primitives: { attributes: { POSITION: number } }[] };
    return data.meshes.some((mesh: Mesh) => {
      if (!HEAD_MESHES.has(mesh.name)) return false;
      const position = data.accessors[mesh.primitives[0].attributes.POSITION];
      return position.type === 'VEC3' && position.count >= 3 && !!data.bufferViews[position.bufferView];
    });
  } catch {
    return false;
  }
}
