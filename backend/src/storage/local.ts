import { randomUUID } from 'node:crypto'
import { access, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import type { Storage } from './types.ts'

const isMissing = (err: unknown) => (err as NodeJS.ErrnoException).code === 'ENOENT'

export class LocalStorage implements Storage {
  readonly root: string

  constructor(root: string) {
    this.root = resolve(root)
  }

  #path(key: string): string {
    const path = resolve(this.root, key)
    if (!path.startsWith(this.root + sep)) throw new Error('Storage key escapes the storage folder')
    return path
  }

  async put(key: string, body: Buffer, _contentType: string): Promise<void> {
    const path = this.#path(key)
    await mkdir(dirname(path), { recursive: true })
    // rename is atomic, so no half written files
    const temp = join(dirname(path), `.${randomUUID()}.tmp`)
    await writeFile(temp, body)
    await rename(temp, path)
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.#path(key))
    } catch (err) {
      if (isMissing(err)) return null
      throw err
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      await access(this.#path(key))
      return true
    } catch (err) {
      if (isMissing(err)) return false
      throw err
    }
  }

  async deleteOlderThan(folder: string, ms: number): Promise<void> {
    const dir = this.#path(folder)
    await mkdir(dir, { recursive: true })
    for (const name of await readdir(dir)) {
      const path = join(dir, name)
      if ((await stat(path)).mtimeMs < Date.now() - ms) await rm(path, { recursive: true })
    }
  }

  async url(key: string): Promise<string> {
    return `/files/${key}`
  }
}
