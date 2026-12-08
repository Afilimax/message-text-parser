import { describe, expect, it } from "vitest"

import { extractOfferFields, extractPrices, extractStoreUrl, extractTitle } from "../src/utils"
import { samuelF3lipePromocoesParser, soOfertaDePlacaDeVideoParser } from "../src/parsers"
import { defaultParser } from "../src"

const GPU = { channelId: "-1002001042931" }
const SAMUEL = { channelId: "-1001768101197" }

describe.each([
    ["soOfertaDePlacaDeVideoParser", soOfertaDePlacaDeVideoParser, GPU],
    ["samuelF3lipePromocoesParser", samuelF3lipePromocoesParser, SAMUEL],
])("%s", (_name, parser, context) => {
    it("só aceita o próprio canal", () => {
        expect(parser.canParse("qualquer", context)).toBe(true)
        expect(parser.canParse("qualquer", { channelId: "-100" })).toBe(false)
        expect(parser.canParse("qualquer")).toBe(false)
    })

    it("lê título, preço, link e cupom (valor em reais x 1000)", () => {
        const text = `🔥 Placa de Vídeo RTX 4060 8GB\n\n💰 Preço: R$ 1.899,90\n🎟 Cupom: PROMO50\n🔗 https://amzn.to/abc123`

        expect(parser.parse(text)).toEqual({
            title: "Placa de Vídeo RTX 4060 8GB",
            price: { value: 1899900, oldValue: null, currency: "BRL" },
            url: "https://amzn.to/abc123",
            coupons: ["PROMO50"],
        })
    })

    it("lê preço antigo (De/Por)", () => {
        const text = `Fonte 650W\nDe R$ 500,00 por R$ 399,00\nhttps://amzn.to/xyz`

        expect(parser.parse(text)).toMatchObject({
            price: { value: 399000, oldValue: 500000 },
        })
    })

    it("retorna null sem link de loja ou sem preço", () => {
        expect(parser.parse("Placa X\nR$ 100,00")).toBeNull()
        expect(parser.parse("Placa X\nhttps://amzn.to/abc")).toBeNull()
    })
})

describe("extract-offer-fields", () => {
    it("título na mesma linha do preço", () => {
        const fields = extractOfferFields("Mouse Gamer XYZ - R$159,90\n-Pix\nhttps://amzn.to/a")

        expect(fields).toEqual({ title: "Mouse Gamer XYZ", value: 159.9, oldValue: null, url: "https://amzn.to/a" })
    })

    it("hashtags com acento e rótulos curtos não viram título", () => {
        expect(extractTitle("#eFácil\nKABUM\nSSD Kingston 480GB\nR$ 200")).toBe("SSD Kingston 480GB")
        expect(extractTitle("#Oferta\nPS5!")).toBe("PS5!")
    })

    it("anúncios de cupom não são oferta", () => {
        expect(extractTitle("NOVO CUPOM DE DESCONTO\nR$ 10")).toBeNull()
        expect(extractOfferFields("CUPONS DE DESCONTO AMAZON\nR$ 10\nhttps://amzn.to/a")).toBeNull()
    })

    it("pula linhas de tópico, chamadas e títulos curtos demais", () => {
        const lines = ["- Pix", "#Oferta", "Ab", "Corre!", "Teclado Mecânico RGB", "R$ 10"]

        expect(extractTitle(lines.join("\n"))).toBe("Teclado Mecânico RGB")
        expect(extractPrices("Produto\nem até 10x Preço: 50,00")).toBeNull()
    })

    it("ignora linhas só de chamada e sem título", () => {
        expect(extractTitle("")).toBeNull()
        expect(extractTitle("https://amzn.to/a")).toBeNull()
    })

    it("preços: rótulo sem R$, preço de cartão/parcela ignorados, oldValue só se maior", () => {
        expect(extractPrices("Produto\nPreço: 929,90")).toEqual({ value: 929.9, oldValue: null })
        expect(extractPrices("Produto\nem até 10x de R$ 50,00\nR$ 450,00")).toEqual({ value: 450, oldValue: null })
        expect(extractPrices("De R$ 100,00 por R$ 150,00")).toEqual({ value: 150, oldValue: null })
        expect(extractPrices("Produto\nDe R$ 100,00\npor R$ 80,00")).toEqual({ value: 80, oldValue: 100 })
        expect(extractPrices("sem preço")).toBeNull()
    })

    it("links: lojas conhecidas, hosts extras e linhas de grupo", () => {
        expect(extractStoreUrl("Grupo https://t.me/grupo\nhttps://link.amazon/xyz")).toBe("https://link.amazon/xyz")
        expect(extractStoreUrl("https://loja.exemplo.com/p", { extraHosts: ["loja.exemplo.com"] })).toBe(
            "https://loja.exemplo.com/p",
        )
        expect(extractStoreUrl("https://t.me/grupo")).toBeNull()
    })

    it("domínio sufixado ou parecido não é loja; URLs válidas seguem aceitas", () => {
        expect(extractStoreUrl("https://amazon.com.evil.example/p")).toBeNull()
        expect(extractStoreUrl("https://amzn.to.evil.example/p")).toBeNull()
        expect(extractStoreUrl("https://evil-amazon.com/p")).toBeNull()
        expect(extractStoreUrl("https://amazon.com")).toBe("https://amazon.com")
        expect(extractStoreUrl("https://www.amazon.com.br:443/p?x=1#a")).toBe("https://www.amazon.com.br:443/p?x=1#a")
        expect(extractStoreUrl("(https://amzn.to)")).toBe("https://amzn.to")
    })

    it("várias ofertas (links e preços distintos) não misturam campos", () => {
        const multi = "Oferta A\nR$ 10,00\nhttps://amzn.to/a\nOferta B\nR$ 20,00\nhttps://amzn.to/b"

        expect(extractOfferFields(multi)).toBeNull()
        // mesmo preço em dois links, ou variantes com um link, continuam sendo uma oferta
        expect(extractOfferFields("Mouse X\nR$ 10,00\nhttps://amzn.to/a\nhttps://amzn.to/b")).not.toBeNull()
        expect(extractOfferFields("SSD X\nR$ 10,00\nR$ 20,00\nhttps://amzn.to/a")).not.toBeNull()
        expect(
            extractOfferFields("Mouse X\nDe R$ 20,00\nPor R$ 10,00\nhttps://amzn.to/a\nhttps://amzn.to/b"),
        ).not.toBeNull()
    })

    it("preço zero é rejeitado", () => {
        expect(extractOfferFields("Brinde grátis\nR$ 0,00\nhttps://amzn.to/a")).toBeNull()
    })
})

describe("defaultParser (regressão)", () => {
    it("usa os parsers novos só com o channelId deles", () => {
        const text = `Placa RTX 4070\nPreço: R$ 3.999,00\nhttps://amzn.to/a`

        expect(defaultParser.parse(text, GPU)?.price.value).toBe(3999000)
        expect(defaultParser.parse(text, SAMUEL)?.price.value).toBe(3999000)
    })

    it("mantém o comportamento dos parsers existentes", () => {
        const text = `👌 Apple iPhone 13 128GB\n💲 Valor: R$ 3.049,00\n👀 https://example.com/oferta`

        expect(defaultParser.parse(text)?.title).toBe("Apple iPhone 13 128GB")
    })
})
