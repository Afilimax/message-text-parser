import {
    pcDoFafaParser,
    tjGamingParser,
    ofertasAdrenalineParser,
    skandarSouzaPromocoesParser,
    promocoesDoTecParser,
    soOfertaDePlacaDeVideoParser,
    samuelF3lipePromocoesParser,
} from "./parsers"
import { MessageTextParser } from "./parser-engine"

export const defaultParser = new MessageTextParser()

// Parsers de canal específico vêm antes dos genéricos: só atuam com o channelId deles.
defaultParser.register(soOfertaDePlacaDeVideoParser)
defaultParser.register(samuelF3lipePromocoesParser)
defaultParser.register(pcDoFafaParser)
defaultParser.register(tjGamingParser)
defaultParser.register(ofertasAdrenalineParser)
defaultParser.register(skandarSouzaPromocoesParser)
defaultParser.register(promocoesDoTecParser)

export { MessageTextParser }
