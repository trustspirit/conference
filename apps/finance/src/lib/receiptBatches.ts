/** Keeps each callable request well under its 10 MB body limit. */
export const MAX_BATCH_BASE64_LENGTH = 6 * 1024 * 1024

/** Splits files, in order, into batches whose summed base64 length stays within the limit; an oversized file goes alone. */
export function batchByBase64Length<T extends { data: string }>(
  files: T[],
  maxLength = MAX_BATCH_BASE64_LENGTH
): T[][] {
  const batches: T[][] = []
  let current: T[] = []
  let length = 0
  for (const file of files) {
    if (current.length > 0 && length + file.data.length > maxLength) {
      batches.push(current)
      current = []
      length = 0
    }
    current.push(file)
    length += file.data.length
  }
  if (current.length > 0) batches.push(current)
  return batches
}
