import { OfferParser, TelegramParserMeta } from "../interfaces"
import { extractCoupons, extractOfferFields } from "../utils"

export const soOfertaDePlacaDeVideoParser: OfferParser<TelegramParserMeta> = {
    name: "so-oferta-de-placa-de-video",
    meta: {
        telegramChannelId: "-1002001042931",
    },
    // Só age no canal dele: sem channelId o motor segue para os demais parsers.
    canParse(_text, context) {
        return context?.channelId === this.meta?.telegramChannelId
    },
    parse(text) {
        const fields = extractOfferFields(text)

        if (!fields) return null

        return {
            title: fields.title,
            price: {
                value: fields.value * 1000,
                oldValue: fields.oldValue === null ? null : fields.oldValue * 1000,
                currency: "BRL",
            },
            url: fields.url,
            coupons: extractCoupons(text),
        }
    },
}
