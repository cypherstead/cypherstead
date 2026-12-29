// Speech needs a program on the PC, so the online version has none.
export const MAX_AUDIO = 1;
export class Voice { status() { return { ready: false, engine: false, canInstall: false, size: 0, system: 'web' }; } stop() {} }
