import { collapseWhiteSpaces } from "./collapse-white-space.util"
import { removeEmojis } from "./remove-emojis.util"
import { parseBrl } from "./money.util"

export type OfferFields = {
    title: string
    value: number
    oldValue: number | null
    url: string
}

export type OfferFieldsOptions = {
    // Hosts de afiliado ou de loja do próprio canal, além das lojas comuns.
    extraHosts?: string[]
}

// Lojas e encurtadores de afiliado comuns. Links de grupo (t.me, WhatsApp) nunca entram.
const COMMON_HOSTS = [
    "amzn.to",
    "link.amazon",
    "amazon.com",
    "amazon.com.br",
    "mercadolivre.com",
    "mercadolivre.com.br",
    "meli.la",
    "aliexpress.com",
    "s.click.aliexpress.com",
    "s.shopee.com.br",
    "shope.ee",
    "shopee.com.br",
    "magazineluiza.onelink.me",
    "divulgador.magalu.com",
    "magazineluiza.com.br",
    "tidd.ly",
    "kabum.com.br",
    "terabyteshop.com.br",
    "pichau.com.br",
    "cutt.ly",
    "bit.ly",
    "l1nk.dev",
    "ofertou.ai",
    "ofertou.xyz",
    "eioferta.com.br",
]

const MAX_TITLE_LENGTH = 200

const AMOUNT = String.raw`(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)`
const PRICE = String.raw`R\$\s*${AMOUNT}`

// O que vem ANTES do primeiro valor da linha mostra que ela descreve parcela, cupom ou desconto, não o preço do produto.
const NOT_PRICE_PREFIX = new RegExp(
    String.raw`(?:\bcupo[mn]s?\b|resgat|\bOFF\b|cashback|frete|acima\s+de|em\s+at[ée]\s+\d+\s*x|\b\d+\s*x\b|\bou\b|sem\s+juros|parcel|cr[ée]dito|desconto|\bgaste\b|pre[cç]o\s+(?:no|na)\s+cart[aã]o)`,
    "i",
)

// Preço sem "R$", como em "Preço: 929,90".
const LABELED_PRICE = new RegExp(String.raw`(?:pre[cç]o|valor)\s*:\s*${AMOUNT}(?![\d,.]*\s*(?:x|%))`, "i")

// Primeira linha que anuncia cupom, evento ou lista, não um produto.
const NOT_OFFER_TITLE = new RegExp(
    String.raw`^(?:(?:novos?|novas?|mais|\+\d+|lista|listão|listao)\s+)*(?:cupo(?:m|ns|n)|evento|ofertas?\b|promos?\b|promo[cç][õo]es|lista)`,
    "i",
)

const GROUP_LINE = /(?:t\.me\/|whatsapp|telegram|chat\.whatsapp|wa\.me)/i
const CALL_LINE = /^(?:corre|aten[cç][aã]o|urgente|parcelado|acabou|booom?)\b[^a-z0-9]*$/i

const lineList = (text: string) =>
    text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)

const hostPattern = (hosts: string[]) => {
    const escaped = hosts.map((host) => host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")

    return new RegExp(
        String.raw`https?:\/\/(?:[a-z0-9-]+\.)*(?:${escaped})(?=[:/?#)\s]|$)(?::\d+)?(?:[/?#][^\s)]*)?`,
        "i",
    )
}

// "De R$ 10 por R$ 10" não é desconto: o preço antigo só vale se for maior que o atual.
const normalizePrices = (value: number, oldValue: number) => ({
    value: value,
    oldValue: oldValue > value ? oldValue : null,
})

export function extractStoreUrls(text: string, options: OfferFieldsOptions = {}): string[] {
    const storeUrl = hostPattern([...COMMON_HOSTS, ...(options.extraHosts ?? [])])
    const urls: string[] = []

    for (const line of lineList(text)) {
        if (GROUP_LINE.test(line) && !storeUrl.test(line)) continue

        if (/resgat|cupom|cupons/i.test(line.replace(/https?:\/\/\S+/g, ""))) continue

        const match = line.match(storeUrl)

        if (match && !urls.includes(match[0])) urls.push(match[0])
    }

    return urls
}

export function extractStoreUrl(text: string, options: OfferFieldsOptions = {}): string | null {
    return extractStoreUrls(text, options)[0] ?? null
}

// Preços de linhas de produto (um por linha, ignorando parcela/cupom/cashback e a linha "De R$").
const linePrices = (text: string) => {
    const values = new Set<number>()

    for (const line of lineList(text)) {
        if (/^\s*de\s*:?\s*R\$/i.test(line)) continue

        const match = line.match(new RegExp(PRICE))

        if (!match || match.index === undefined || NOT_PRICE_PREFIX.test(line.slice(0, match.index))) continue

        values.add(parseBrl(match[1]))
    }

    return values
}

// Mais de um link de loja e mais de um preço distinto: várias ofertas, misturar campos seria errado.
const isMultiOffer = (text: string, urls: string[]) => urls.length > 1 && linePrices(text).size > 1

export function extractPrices(text: string): { value: number; oldValue: number | null } | null {
    const lines = lineList(text)

    for (const line of lines) {
        const fromTo = line.match(new RegExp(String.raw`\bde\s*:?\s*${PRICE}\s*(?:por|->|»|para)\s*:?\s*${PRICE}`, "i"))

        if (fromTo) return normalizePrices(parseBrl(fromTo[2]), parseBrl(fromTo[1]))
    }

    for (let index = 0; index < lines.length; index++) {
        if (!/^\s*de\s*:?\s*R\$/i.test(lines[index])) continue

        const next = lines.slice(index + 1).find((candidate) => /\bpor\s*:?\s*R\$/i.test(candidate))
        const oldMatch = lines[index].match(new RegExp(PRICE))
        const newMatch = next?.match(new RegExp(String.raw`\bpor\s*:?\s*${PRICE}`, "i"))

        if (oldMatch && newMatch) return normalizePrices(parseBrl(newMatch[1]), parseBrl(oldMatch[1]))
    }

    for (const line of lines) {
        const match = line.match(new RegExp(PRICE))

        if (!match || match.index === undefined) continue

        if (NOT_PRICE_PREFIX.test(line.slice(0, match.index))) continue

        return { value: parseBrl(match[1]), oldValue: null }
    }

    for (const line of lines) {
        const match = line.match(LABELED_PRICE)

        if (!match || match.index === undefined) continue

        if (!NOT_PRICE_PREFIX.test(line.slice(0, match.index))) return { value: parseBrl(match[1]), oldValue: null }
    }

    return null
}

// Texto do título numa linha: se o preço vem na mesma linha ("Produto - R$ 10"), o título é só o que vem antes.
const cleanTitle = (line: string) => {
    const priceIndex = line.search(new RegExp(PRICE))
    const beforePrice = priceIndex >= 0 ? line.slice(0, priceIndex) : line

    return collapseWhiteSpaces(
        removeEmojis(beforePrice)
            .replace(/^[\s\-–—•:|>]+/, "")
            .replace(/[\s\-–—•:|>]+$/, "")
            .replace(/^\((?:app|site|pix)\)\s*/i, "")
            .replace(/^#[\p{L}\p{N}_]+\s*/u, ""),
    )
}

const MIN_LABEL_LENGTH = 6

export function extractTitle(text: string): string | null {
    const candidates: string[] = []

    for (const line of lineList(text)) {
        if (/^#[\p{L}\p{N}_]+$/u.test(line)) continue

        if (/https?:\/\//.test(line)) continue

        if (/^[-–—•]\s*\S/.test(line) && line.length < 40) continue

        const title = cleanTitle(line)

        if (title.length < 3) continue

        if (CALL_LINE.test(title)) continue

        if (NOT_OFFER_TITLE.test(title)) return null

        candidates.push(title)

        // Um rótulo curto ("KABUM", "Fans", "PS5!") não basta: prefere a próxima linha mais descritiva.
        if (title.length >= MIN_LABEL_LENGTH || candidates.length === 2) break
    }

    const best = candidates.find((candidate) => candidate.length >= MIN_LABEL_LENGTH) ?? candidates[0]

    return best ? best.slice(0, MAX_TITLE_LENGTH).trim() : null
}

export function extractOfferFields(text: string, options: OfferFieldsOptions = {}): OfferFields | null {
    const title = extractTitle(text)
    const prices = extractPrices(text)
    const urls = extractStoreUrls(text, options)
    const url = urls[0]

    if (isMultiOffer(text, urls)) return null

    if (!title || !prices || !url || prices.value <= 0) return null

    return { title: title, value: prices.value, oldValue: prices.oldValue, url: url }
}
