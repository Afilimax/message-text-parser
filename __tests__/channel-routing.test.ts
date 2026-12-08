import { describe, expect, it } from "vitest"

import {
    ofertasAdrenalineParser,
    pcDoFafaParser,
    promocoesDoTecParser,
    skandarSouzaPromocoesParser,
    tjGamingParser,
} from "../src/parsers"
import { defaultParser } from "../src"

const URL = "https://amzn.to/abc123"

const existingChannels = [
    pcDoFafaParser,
    tjGamingParser,
    ofertasAdrenalineParser,
    skandarSouzaPromocoesParser,
    promocoesDoTecParser,
].map((parser) => ({ name: parser.name, channelId: parser.meta!.telegramChannelId }))

const messages: Record<string, string> = {
    "pc-do-fafa": `👌 Apple iPhone 13 128GB\n💲 Valor: R$ 3.049,00\n👀 ${URL}`,
    "tj-gaming": `🔥 SSD NVMe 1TB\n💵 R$ 314,90\n${URL}`,
    "ofertas-adrenaline": `🔥 Mouse Gamer XYZ por R$ 99,90\n${URL}`,
    skandar: `🔥 Teclado Mecânico RGB 💰 R$ 199,90 Cupom: TECLA10\n${URL}`,
    "promocoes-do-tec": `🚨 Fone Bluetooth\n💲 R$ 89,90\n${URL}`,
    generico: `Placa de Vídeo RTX 4060\nPreço: R$ 1.899,90\n${URL}`,
    "resgate-sem-preco": `Resgate aqui seu cupom\n${URL}`,
    "sem-oferta": "bom dia, grupo",
    "so-cupom": "Cupom: PROMO50",
}

describe("roteamento por channelId nos canais existentes (regressão)", () => {
    describe.each(existingChannels)("canal $name ($channelId)", ({ channelId }) => {
        it.each(Object.entries(messages))("mesmo resultado com e sem channelId: %s", (_name, text) => {
            expect(defaultParser.parse(text, { channelId })).toEqual(defaultParser.parse(text))
        })
    })

    it("um channelId desconhecido não muda nenhum resultado", () => {
        for (const text of Object.values(messages)) {
            expect(defaultParser.parse(text, { channelId: "-1009999999999" })).toEqual(defaultParser.parse(text))
        }
    })

    it("os IDs dos canais novos só afetam esses canais", () => {
        const text = messages.generico

        expect(defaultParser.parse(text, { channelId: "-1002001042931" })).toMatchObject({ url: URL })
        expect(defaultParser.parse(text, { channelId: "-1001768101197" })).toMatchObject({ url: URL })
    })
})
