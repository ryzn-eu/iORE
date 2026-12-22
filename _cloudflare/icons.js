import fs from 'node:fs'
const ids =
  'chevron-down chevron-right chevron-left search menu x user-round arrow-right arrow-up-right arrow-left arrow-up calculator leaf wind zap droplet flame wifi waves house building-2 check circle-check plus minus headphones clock sun panels-top-left chart-no-axes-column gauge key-round file-text files copy log-out refresh-cw download trash-2 eye eye-off shield-check triangle-alert settings-2 circle-help wallet solar-panel mail send lock-keyhole external-link list-filter messages-square receipt-text circle-user-round plug map-pin calendar-days badge-check landmark lightbulb network history mountain sun-medium globe mail-check cable smartphone'.split(
    ' ',
  )
const body = ids
  .map((id) => {
    const file = 'node_modules/lucide-static/icons/' + id + '.svg'
    if (!fs.existsSync(file)) {
      console.log(id)
      return ''
    }
    return (
      '<symbol id="' +
      id +
      '" viewBox="0 0 24 24">' +
      fs
        .readFileSync(file, 'utf8')
        .split(/<svg[^>]*>/)[1]
        .split('</svg>')[0] +
      '</symbol>'
    )
  })
  .join('\n')
fs.writeFileSync('../assets/icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>')
