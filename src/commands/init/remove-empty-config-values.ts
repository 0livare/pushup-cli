export function removeEmptyConfigValues<T extends object>(configObj: T) {
  for (const key in configObj) {
    if (!configObj[key]) delete configObj[key]
  }
}
