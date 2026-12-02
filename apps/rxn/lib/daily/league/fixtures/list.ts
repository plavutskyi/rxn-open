/**
 * Hyperliquid’s answers in the venue’s own shapes for the forecasters’ league on a machine of one’s own and in
 * the tests: `outcomeMeta`, `outcomeTemplates` and spot’s contexts of seven outcomes taken from the recorded HIP-4 list
 * (`lib/predictions/fixtures/outcomes.json`, recorded on mainnet and testnet in October 2026; the markets and figures are
 * an illustration). The list’s times are moved to after today when asked (`fixtures.ts`). Nothing here is a live price.
 *
 * A module, not a JSON file, so the server’s bundle carries it as it is. Pure.
 */
export const LIST_FIXTURE = {
  "outcomeMeta": {
    "outcomes": [
      {
        "outcome": 6297,
        "name": "Recurring",
        "description": "class:priceBinary|underlying:BTC|expiry:20261102-0600|targetPrice:110000|period:1d",
        "sideSpecs": [
          {
            "name": "Yes"
          },
          {
            "name": "No"
          }
        ],
        "quoteToken": "USDC"
      },
      {
        "outcome": 6298,
        "name": "Recurring",
        "description": "class:priceBinary|underlying:ETH|expiry:20261102-0600|targetPrice:3900|period:1d",
        "sideSpecs": [
          {
            "name": "Yes"
          },
          {
            "name": "No"
          }
        ],
        "quoteToken": "USDC"
      },
      {
        "outcome": 6299,
        "name": "Recurring",
        "description": "class:priceBinary|underlying:HYPE|expiry:20261102-0600|targetPrice:48|period:1d",
        "sideSpecs": [
          {
            "name": "Yes"
          },
          {
            "name": "No"
          }
        ],
        "quoteToken": "USDC"
      },
      {
        "outcome": 1210,
        "name": "template:binaryPrice",
        "description": "perp:SOL|priceDescription:SOL-USDC perp mark|seconds:60|threshold:200|time:20261107-0000",
        "sideSpecs": [
          {
            "name": "template:Yes"
          },
          {
            "name": "template:No"
          }
        ],
        "quoteToken": "USDC",
        "venue": "out",
        "deployerFeeScale": "1.0"
      },
      {
        "outcome": 1215,
        "name": "template:binaryPrice",
        "description": "perp:xyz:SP500|priceDescription:SP500-USDC perp mark|seconds:60|threshold:6900|time:20261106-2100",
        "sideSpecs": [
          {
            "name": "template:Yes"
          },
          {
            "name": "template:No"
          }
        ],
        "quoteToken": "USDC",
        "venue": "out",
        "deployerFeeScale": "1.0"
      },
      {
        "outcome": 4667,
        "name": "template:sportsContestWinner",
        "description": "competition:NFL|contestType:game|countedPlay:regulation time and any overtime|officialSource:ESPN|participantA:Philadelphia Eagles|participantB:Chicago Bears|resolutionDeadline:20261103-0715|scheduledStart:20261103-0115|season:2026|shortNameA:Eagles|shortNameB:Bears|sport:football|stage:Regular Season",
        "sideSpecs": [
          {
            "name": "template:{shortNameA}"
          },
          {
            "name": "template:{shortNameB}"
          }
        ],
        "quoteToken": "USDC",
        "venue": "txyz"
      },
      {
        "outcome": 7030,
        "name": "template:companyIpoConfirmed",
        "description": "company:SpaceX|dateTime:20261231-2359",
        "sideSpecs": [
          {
            "name": "template:Yes"
          },
          {
            "name": "template:No"
          }
        ],
        "quoteToken": "USDC",
        "venue": "skew",
        "deployerFeeScale": "1.0"
      }
    ],
    "questions": []
  },
  "outcomeTemplates": [
    {
      "id": "binaryPrice",
      "role": {
        "standaloneOutcome": {
          "sideNames": [
            "Yes",
            "No"
          ]
        }
      },
      "name": "{perp} above {threshold} at {time}?",
      "description": "The market resolves to Yes if the {perp} price is above {threshold} at {time}, and otherwise resolves to No. Settlement is according to the {seconds}-second TWAP of {priceDescription} price ending at {time}. metadata=category:price|subCategory:N/A",
      "keywords": [
        [
          "perp",
          "hlPerp"
        ],
        [
          "priceDescription",
          "string"
        ],
        [
          "seconds",
          "uInt"
        ],
        [
          "threshold",
          "uDecimal"
        ],
        [
          "time",
          "dateTime"
        ]
      ]
    },
    {
      "id": "priceTouch",
      "role": {
        "standaloneOutcome": {
          "sideNames": [
            "Yes",
            "No"
          ]
        }
      },
      "name": "{perp} touches {target} by {time}",
      "description": "The market resolves to Yes if the {perp} price touches {target} at or before {time}, and otherwise resolves to No. metadata=category:price|subCategory:N/A",
      "keywords": [
        [
          "perp",
          "hlPerp"
        ],
        [
          "priceDescription",
          "string"
        ],
        [
          "seconds",
          "uInt"
        ],
        [
          "target",
          "uDecimal"
        ],
        [
          "time",
          "dateTime"
        ]
      ]
    },
    {
      "id": "sportsContestWinner",
      "role": {
        "standaloneOutcome": {
          "sideNames": [
            "{shortNameA}",
            "{shortNameB}"
          ]
        }
      },
      "name": "{competition} {stage}: {participantA} v {participantB}",
      "description": "This {sport} market has two sides, {shortNameA} for {participantA} and {shortNameB} for {participantB}. The market resolves to 0.5 if the Contest Result is a draw, records a no contest or no winner, names an unlisted winner, or is not established by {resolutionDeadline} UTC. metadata=category:sports|subCategory:{sport}",
      "keywords": [
        [
          "competition",
          "string"
        ],
        [
          "contestType",
          "string"
        ],
        [
          "countedPlay",
          "string"
        ],
        [
          "officialSource",
          "string"
        ],
        [
          "participantA",
          "string"
        ],
        [
          "participantB",
          "string"
        ],
        [
          "resolutionDeadline",
          "dateTime"
        ],
        [
          "scheduledStart",
          "dateTime"
        ],
        [
          "season",
          "string"
        ],
        [
          "shortNameA",
          "shortString"
        ],
        [
          "shortNameB",
          "shortString"
        ],
        [
          "sport",
          "string"
        ],
        [
          "stage",
          "string"
        ]
      ]
    },
    {
      "id": "sportsTournamentNoWinner2",
      "role": {
        "questionOutcome": {
          "parent": "sportsTournamentWinner"
        }
      },
      "name": "No winner",
      "description": "This outcome resolves to Yes if the parent question's fallback conditions apply, and otherwise resolves to No.",
      "keywords": []
    },
    {
      "id": "sportsTournamentParticipant",
      "role": {
        "questionOutcome": {
          "parent": "sportsTournamentWinner"
        }
      },
      "name": "{participant}",
      "description": "This outcome resolves to Yes if {participant} is named the sole winner of the Tournament under the parent question's rules.",
      "keywords": [
        [
          "participant",
          "string"
        ]
      ]
    },
    {
      "id": "sportsTournamentWinner",
      "role": "question",
      "name": "{season} {competition} winner",
      "description": "This {sport} market has one named outcome per listed participant in the {season} {competition} (the \"Tournament\") plus the fallback. Exactly one outcome resolves to Yes; every other outcome resolves to No. metadata=category:sports|subCategory:{sport}",
      "keywords": [
        [
          "competition",
          "string"
        ],
        [
          "officialSource",
          "string"
        ],
        [
          "resolutionDeadline",
          "dateTime"
        ],
        [
          "season",
          "string"
        ],
        [
          "sport",
          "string"
        ]
      ]
    },
    {
      "id": "companyIpoConfirmed",
      "role": {
        "standaloneOutcome": {
          "sideNames": [
            "Yes",
            "No"
          ]
        }
      },
      "name": "{company} IPO confirmed by {dateTime}",
      "description": "The market resolves to Yes if {company}'s first public common-equity offering for a regulated exchange listing is publicly confirmed at or before {dateTime}. Otherwise, it resolves to No. metadata=category:economics|subCategory:N/A",
      "keywords": [
        [
          "company",
          "string"
        ],
        [
          "dateTime",
          "dateTime"
        ]
      ]
    }
  ],
  "spotMetaAndAssetCtxs": [
    {
      "universe": [],
      "tokens": []
    },
    [
      {
        "prevDayPx": "0.40000",
        "dayNtlVlm": "184230.00000",
        "markPx": "0.430000",
        "midPx": "0.430000",
        "circulatingSupply": "142814.0",
        "coin": "#62970",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "428442.0"
      },
      {
        "prevDayPx": "0.60000",
        "dayNtlVlm": "110538.00000",
        "markPx": "0.570000",
        "midPx": "0.570000",
        "circulatingSupply": "142814.0",
        "coin": "#62971",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "323211.0"
      },
      {
        "prevDayPx": "0.33000",
        "dayNtlVlm": "96410.00000",
        "markPx": "0.360000",
        "midPx": "0.360000",
        "circulatingSupply": "89269.0",
        "coin": "#62980",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "267806.0"
      },
      {
        "prevDayPx": "0.67000",
        "dayNtlVlm": "57846.00000",
        "markPx": "0.640000",
        "midPx": "0.640000",
        "circulatingSupply": "89269.0",
        "coin": "#62981",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "150641.0"
      },
      {
        "prevDayPx": "0.54000",
        "dayNtlVlm": "57220.00000",
        "markPx": "0.570000",
        "midPx": "0.570000",
        "circulatingSupply": "33462.0",
        "coin": "#62990",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "100386.0"
      },
      {
        "prevDayPx": "0.46000",
        "dayNtlVlm": "34332.00000",
        "markPx": "0.430000",
        "midPx": "0.430000",
        "circulatingSupply": "33462.0",
        "coin": "#62991",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "133070.0"
      },
      {
        "prevDayPx": "0.28000",
        "dayNtlVlm": "33870.00000",
        "markPx": "0.310000",
        "midPx": "0.310000",
        "circulatingSupply": "36419.0",
        "coin": "#12100",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "109258.0"
      },
      {
        "prevDayPx": "0.72000",
        "dayNtlVlm": "20322.00000",
        "markPx": "0.690000",
        "midPx": "0.690000",
        "circulatingSupply": "36419.0",
        "coin": "#12101",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "49087.0"
      },
      {
        "prevDayPx": "0.61000",
        "dayNtlVlm": "28650.00000",
        "markPx": "0.640000",
        "midPx": "0.640000",
        "circulatingSupply": "14922.0",
        "coin": "#12150",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "44766.0"
      },
      {
        "prevDayPx": "0.39000",
        "dayNtlVlm": "17190.00000",
        "markPx": "0.360000",
        "midPx": "0.360000",
        "circulatingSupply": "14922.0",
        "coin": "#12151",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "79583.0"
      },
      {
        "prevDayPx": "0.55000",
        "dayNtlVlm": "142760.00000",
        "markPx": "0.580000",
        "midPx": "0.580000",
        "circulatingSupply": "82046.0",
        "coin": "#46670",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "246138.0"
      },
      {
        "prevDayPx": "0.45000",
        "dayNtlVlm": "85656.00000",
        "markPx": "0.420000",
        "midPx": "0.420000",
        "circulatingSupply": "82046.0",
        "coin": "#46671",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "339905.0"
      },
      {
        "prevDayPx": "0.09000",
        "dayNtlVlm": "8830.00000",
        "markPx": "0.120000",
        "midPx": "0.120000",
        "circulatingSupply": "24528.0",
        "coin": "#70300",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "73583.0"
      },
      {
        "prevDayPx": "0.91000",
        "dayNtlVlm": "5298.00000",
        "markPx": "0.880000",
        "midPx": "0.880000",
        "circulatingSupply": "24528.0",
        "coin": "#70301",
        "totalSupply": "184467440737095.53125",
        "dayBaseVlm": "10034.0"
      }
    ]
  ]
} as const;
