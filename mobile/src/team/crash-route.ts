// The screen on top, kept outside React so a crash handler can name it. ShellB feeds it
// on every navigation change; a crash before the first change reports no route.
let current: string | undefined

export function setCurrentRoute(route: string | undefined): void {
  current = typeof route === 'string' && route !== '' ? route.slice(0, 80) : undefined
}

export function currentRoute(): string | undefined { return current }
