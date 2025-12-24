import {
  Texture,
  TextureLoader,
  type LoadingManager,
  SRGBColorSpace,
  ClampToEdgeWrapping,
  LinearFilter
} from 'three'

type CacheEntry = {
  texture: Texture
  refs: number
  promise?: Promise<Texture>
}

const loader = new TextureLoader()

const cache = new Map<string, CacheEntry>()

function configureTexture(tex: Texture) {
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = ClampToEdgeWrapping
  tex.wrapT = ClampToEdgeWrapping
  tex.minFilter = LinearFilter
  tex.magFilter = LinearFilter
  tex.needsUpdate = true
}

export function setTextureLoadingManager(manager: LoadingManager) {
  loader.manager = manager
}

export function acquireTexture(url: string): Promise<Texture> {
  const existing = cache.get(url)
  if (existing) {
    existing.refs += 1
    if (existing.promise) return existing.promise
    return Promise.resolve(existing.texture)
  }

  const entry: CacheEntry = {
    texture: new Texture(),
    refs: 1
  }

  entry.promise = new Promise<Texture>((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        configureTexture(tex)
        entry.texture = tex
        entry.promise = undefined
        resolve(tex)
      },
      undefined,
      (err) => {
        cache.delete(url)
        reject(err)
      }
    )
  })

  cache.set(url, entry)
  return entry.promise
}

export function releaseTexture(url: string) {
  const entry = cache.get(url)
  if (!entry) return

  entry.refs -= 1
  if (entry.refs > 0) return

  cache.delete(url)
  try {
    entry.texture.dispose()
  } catch {
    // noop
  }
}
