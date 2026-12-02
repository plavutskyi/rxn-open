/** Words of the day's band on the Predictions storefront: the biggest win and loss of the last 24 hours. */
const predictDay = {
  label: "최근 24시간",
  region: "최근 24시간의 최대 수익과 같은 마켓의 최대 손실",
  win: "최대 수익",
  loss: "반대편",
  wallet: "지갑 {who}",
  info: "데이터 출처",
  infoBody: "Polymarket 공개 데이터. 수익: 최근 24시간 동안 정산된 가장 큰 결과. 반대편: 그 수익이 정산된 마켓에서의 가장 큰 손실. 둘 다 한 지갑이 그 마켓에서 낸 전체 결과로, 양쪽을 모두 합칩니다(투입 금액과 돌아온 금액). Hyperliquid 이벤트 마켓은 아직 정산된 마켓의 보유자를 공개하지 않습니다. 다른 사람의 결과는 다음 결과에 대해 아무것도 말해 주지 않습니다.",
  share: "X에 공유",
  shareText: "최근 24시간 Polymarket 최대 수익: {side}에 {usd} — {market}",
};

export default predictDay;
