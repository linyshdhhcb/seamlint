import { readFileSync } from 'node:fs'
export function garmentFiles(original = false): Record<string, string> {
  const inputs = JSON.parse(readFileSync('tests/fixtures/garments.json', 'utf8'))
  const files: Record<string, string> = {}
  for (const [key, value] of Object.entries(inputs)) files[key] = JSON.stringify(value)
  for (const key of [
    'gpg/tee',
    'gc/hoody_mean_specification',
    'gc/dress_pencil_specification',
    'fc/dress',
  ]) {
    files[key] = readFileSync('examples/garments/' + key.split('/')[1] + '.json', 'utf8')
  }
  if (original)
    for (const key of Object.keys(files)) files[key] = readFileSync('work/' + key + '.json', 'utf8')
  return files
}
