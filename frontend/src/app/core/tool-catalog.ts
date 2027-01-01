export interface ToolCardDef {
  route: string;
  icon: string;
  titleKey: string;
  descKey: string;
}

export interface ToolGroupDef {
  key: string;
  icon: string;
  labelKey: string;
  cards: readonly ToolCardDef[];
}

export const NEWS_NAV_ICON = '📰';

export const TOOL_GROUPS: readonly ToolGroupDef[] = [
  {
    key: 'code',
    icon: '</>',
    labelKey: 'home.group.code',
    cards: [
      {
        route: '/tools/json-formatter',
        icon: '{}',
        titleKey: 'tools.jsonFormatter.title',
        descKey: 'tools.jsonFormatter.desc'
      },
      {
        route: '/tools/image-base64',
        icon: '🖼',
        titleKey: 'tools.imageBase64.title',
        descKey: 'tools.imageBase64.desc'
      },
      {
        route: '/tools/jwt',
        icon: 'JWT',
        titleKey: 'tools.jwt.title',
        descKey: 'tools.jwt.desc'
      }
    ]
  },
  {
    key: 'text',
    icon: '≡',
    labelKey: 'home.group.text',
    cards: [
      {
        route: '/tools/diff',
        icon: '±',
        titleKey: 'home.tool.diff.name',
        descKey: 'home.tool.diff.desc'
      }
    ]
  },
  {
    key: 'tech',
    icon: '⚙',
    labelKey: 'home.group.tech',
    cards: [
      {
        route: '/tools/qr-code',
        icon: '▦',
        titleKey: 'tools.qrCode.title',
        descKey: 'tools.qrCode.desc'
      }
    ]
  },
  {
    key: 'tournament',
    icon: '🏆',
    labelKey: 'home.group.tournament',
    cards: [
      {
        route: '/tools/swiss-round',
        icon: '⇄',
        titleKey: 'home.tool.swissRound.name',
        descKey: 'home.tool.swissRound.desc'
      }
    ]
  }
];
