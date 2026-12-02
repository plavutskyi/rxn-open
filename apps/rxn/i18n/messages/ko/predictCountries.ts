import type { Messages } from '../index.ts';

/** 예측을 살 수 없는 곳, 영어 `predictCountries.ts`와 같아요. */
const predictCountries = {
  ticket: '일부 국가에서는 이용할 수 없어요',
  head: {
    venue: '플랫폼',
    where: '이용 불가 지역',
    source: '출처',
  },
  rows: {
    rxn: 'RXN의 모든 예측',
    hyperliquid: 'Hyperliquid(무기한 선물, 현물, HIP-3, 결과 마켓 HIP-4)',
    agg: 'AGG와 아래의 모든 플랫폼',
  },
  places: {
    usTerritories: '미국령 지역',
    ontario: '온타리오주(캐나다)',
    crimea: '크림반도',
    donetsk: '도네츠크주',
    luhansk: '루한스크주',
    occupied: '러시아가 점령한 우크라이나 지역',
    russiaBelarus: '러시아와 벨라루스(제재가 적용되는 범위에서)',
    sanctioned: '제재 대상자 전원',
    exportControls: '제재 또는 수출 통제 대상 지역',
  },
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: '국가 전자통신 규제 기관(NKEK)의 {date} 결정에 따라 접속 제한',
    hlCitizens: '제재 또는 수출 통제 대상 지역의 시민도 거주지와 관계없이 포함',
    hip4More: '결과 마켓(HIP-4)은 Hyperliquid가 지정하는 다른 지역에서도 닫힐 수 있어요',
    venueList: '{venue} 자체 목록에 있는 지역',
    venueTerms: '{venue} 자체 약관에 있는 지역',
    eachTerms: '각 플랫폼 약관에 있는 지역',
  },
  source: {
    rxn: '제한 관할 지역',
    sanctioned: '제재 대상 관할 지역',
    terms: '{venue} 약관',
    list: '{venue} 목록',
    site: '{venue} 웹사이트',
    decision: {
      nkek: 'NKEK 결정 제{number}호({date})',
    },
    others: '각 플랫폼의 약관',
    checked: '{date} 확인',
  },
  prevail: '각 플랫폼의 현행 약관이 이 표보다 우선해요.',
  yours: '있는 곳에서 예측이 허용되는지는 본인이 직접 확인할 책임이 있어요.',
} satisfies Messages['predictCountries'];

export default predictCountries;
