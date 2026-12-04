/**
 * Penghu Tourism & Vernacular Toponym VGI Seed Dataset
 * Authentic Penghu coordinates (WGS84) with vernacular names, local Hokkien (Taigi) names,
 * tourist nicknames, scholarly notes, multi-role input counts, and sample pending moderation items.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PenghuSeedData = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const PLACE_CATEGORY_GROUPS = [
    {
      group: '海岸地質與自然地景',
      items: [
        '玄武岩柱／海蝕洞／海蝕平台',
        '沙灘／貝殼沙岸／陸連島潮間帶',
        '島嶼／無人島／礁岩／岬角',
        '山丘／高地／自然觀景處'
      ]
    },
    {
      group: '海洋人文與傳統聚落',
      items: [
        '石滬／潮間帶傳統漁業設施',
        '漁港／碼頭／渡船頭／海堤',
        '古厝聚落／硓𥑮石建築群',
        '宮廟／石敢當／鎮風塔／信仰地標',
        '燈塔／砲台／軍事與歷史遺蹟'
      ]
    },
    {
      group: '觀光遊憩與公共空間',
      items: [
        '老街／市集／商圈地標',
        '跨海大橋／道路／步道／自行車道',
        '公園／親水廣場／遊客中心／涼亭',
        '眷村／文化園區／展館'
      ]
    },
    {
      group: '其他景點或地物',
      items: [
        '其他景點地物（請於備註補充說明）'
      ]
    }
  ];

  const RESPONDENT_ROLES = [
    {
      id: 'resident',
      label: '澎湖居民',
      shortLabel: '澎湖居民',
      description: '現居或曾長住於澎湖各鄉市之在地居民'
    },
    {
      id: 'tourist',
      label: '遊客',
      shortLabel: '遊客',
      description: '造訪澎湖旅遊、自由行、跳島或參訪之旅客'
    },
    {
      id: 'scholar',
      label: '學者／研究人員',
      shortLabel: '學者',
      description: '地理學、地名學、語言學、文史、觀光或 GIS 領域研究者'
    },
    {
      id: 'other',
      label: '其他身份',
      shortLabel: '其他',
      description: '如導遊領隊、短期駐點工作者、志工、旅外鄉親等'
    }
  ];

  const INITIAL_PLACES = [
    {
      id: 'ph-001',
      lat: 23.56472,
      lon: 119.56442,
      township: '馬公市',
      category: '宮廟／石敢當／鎮風塔／信仰地標',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '馬公市', yearsKnown: 42, education: '大學／專科' },
      createdAt: '2026-10-12T09:15:00Z',
      updatedAt: '2026-11-28T14:20:00Z',
      roleCounts: { resident: 14, tourist: 9, scholar: 5, other: 2 },
      names: [
        {
          id: 'nm-001a',
          name: '澎湖天后宮',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '臺灣歷史最悠久的媽祖廟，觀光地圖與導覽皆使用此正式名稱。',
          createdAt: '2026-10-12T09:15:00Z',
          knowledge: { active: 26, passive: 3, unknown: 0 }
        },
        {
          id: 'nm-001b',
          name: '媽宮',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '馬公地名的歷史根源（Mā-kiong），日治大正九年（1920）才改寫為日文同音漢字「馬公」。',
          createdAt: '2026-10-14T11:05:00Z',
          knowledge: { active: 18, passive: 9, unknown: 2 }
        },
        {
          id: 'nm-001c',
          name: '娘媽宮',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'scholar',
          note: '明清方志與老一輩澎湖台語口語常見古稱。',
          createdAt: '2026-10-19T16:40:00Z',
          knowledge: { active: 6, passive: 14, unknown: 8 }
        }
      ],
      notes: [
        {
          id: 'nt-001a',
          targetName: '媽宮',
          text: '馬公市區老一輩指路講「去媽宮口」就是指天后宮前正義街與中央街口一帶。',
          status: 'approved',
          contributorRole: 'resident',
          createdAt: '2026-10-15T08:20:00Z'
        }
      ]
    },
    {
      id: 'ph-002',
      lat: 23.56515,
      lon: 119.56503,
      township: '馬公市',
      category: '老街／市集／商圈地標',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '馬公市', yearsKnown: 35, education: '碩博士' },
      createdAt: '2026-10-12T10:00:00Z',
      updatedAt: '2026-11-25T10:00:00Z',
      roleCounts: { resident: 11, tourist: 8, scholar: 3, other: 1 },
      names: [
        {
          id: 'nm-002a',
          name: '中央老街',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '遊客購買黑糖糕與散步必訪老街。',
          createdAt: '2026-10-12T10:00:00Z',
          knowledge: { active: 21, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-002b',
          name: '街內',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '澎湖各鄉村居民早期進馬公城內採買，台語習慣稱「去街內（Koe-lāi）」。',
          createdAt: '2026-10-16T09:30:00Z',
          knowledge: { active: 15, passive: 5, unknown: 3 }
        },
        {
          id: 'nm-002c',
          name: '大井街',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'scholar',
          note: '清代文獻記載名稱，因北端四眼井（大井）聚集成市而得名。',
          createdAt: '2026-10-20T14:10:00Z',
          knowledge: { active: 4, passive: 11, unknown: 7 }
        }
      ],
      notes: [
        {
          id: 'nt-002a',
          targetName: '街內',
          text: '早年七美、望安或白沙居民搭船搭車來馬公辦事，都會說「來去街內買物件」。',
          status: 'approved',
          contributorRole: 'resident',
          createdAt: '2026-10-18T12:00:00Z'
        }
      ]
    },
    {
      id: 'ph-003',
      lat: 23.56565,
      lon: 119.56512,
      township: '馬公市',
      category: '燈塔／砲台／軍事與歷史遺蹟',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '馬公市', yearsKnown: 28 },
      createdAt: '2026-10-13T08:00:00Z',
      updatedAt: '2026-11-20T08:00:00Z',
      roleCounts: { resident: 7, tourist: 8, scholar: 2, other: 1 },
      names: [
        {
          id: 'nm-003a',
          name: '四眼井',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '井口覆蓋石板鑿有四個圓形汲水孔，旁有藥膳蛋攤位。',
          createdAt: '2026-10-13T08:00:00Z',
          knowledge: { active: 17, passive: 1, unknown: 0 }
        },
        {
          id: 'nm-003b',
          name: '四孔井',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '澎湖台語直稱「四孔井（Sì-kháng-tsénn）」，原為一口大井，為防墜井加上四孔石蓋。',
          createdAt: '2026-10-15T17:10:00Z',
          knowledge: { active: 12, passive: 4, unknown: 2 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-004',
      lat: 23.56921,
      lon: 119.56152,
      township: '馬公市',
      category: '公園／親水廣場／遊客中心／涼亭',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 4 },
      createdAt: '2026-10-13T11:30:00Z',
      updatedAt: '2026-11-26T18:00:00Z',
      roleCounts: { resident: 9, tourist: 14, scholar: 1, other: 2 },
      names: [
        {
          id: 'nm-004a',
          name: '觀音亭',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'resident',
          note: '馬公居民晨泳、散步與觀賞夕陽的海濱休憩區。',
          createdAt: '2026-10-13T11:30:00Z',
          knowledge: { active: 24, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-004b',
          name: '西瀛虹橋（花火節主場地）',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'tourist',
          note: '遊客提到澎湖國際海上花火節施放點時常直接稱呼「彩虹橋」或「西瀛虹橋」。',
          createdAt: '2026-10-17T20:15:00Z',
          knowledge: { active: 19, passive: 5, unknown: 2 }
        }
      ],
      notes: [
        {
          id: 'nt-004a',
          targetName: '觀音亭',
          text: '退潮時堤防內側潮間帶也是早期馬公小孩撿螺仔的地方。',
          status: 'approved',
          contributorRole: 'resident',
          createdAt: '2026-10-21T09:00:00Z'
        }
      ]
    },
    {
      id: 'ph-005',
      lat: 23.56372,
      lon: 119.55825,
      township: '馬公市',
      category: '眷村／文化園區／展館',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 2 },
      createdAt: '2026-10-14T14:00:00Z',
      updatedAt: '2026-11-18T14:00:00Z',
      roleCounts: { resident: 5, tourist: 7, scholar: 2, other: 1 },
      names: [
        {
          id: 'nm-005a',
          name: '篤行十村',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '全臺歷史最悠久的眷村之一，結合張雨生與潘安邦紀念館。',
          createdAt: '2026-10-14T14:00:00Z',
          knowledge: { active: 14, passive: 1, unknown: 0 }
        },
        {
          id: 'nm-005b',
          name: '重光／島松官舍區',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'scholar',
          note: '日治時期原為澎湖島要塞司令部與馬公重砲兵大隊軍官官舍群。',
          createdAt: '2026-10-25T15:20:00Z',
          knowledge: { active: 2, passive: 7, unknown: 6 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-006',
      lat: 23.51342,
      lon: 119.59192,
      township: '馬公市',
      category: '沙灘／貝殼沙岸／陸連島潮間帶',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '馬公市', yearsKnown: 51 },
      createdAt: '2026-10-14T16:20:00Z',
      updatedAt: '2026-11-29T11:10:00Z',
      roleCounts: { resident: 10, tourist: 9, scholar: 4, other: 1 },
      names: [
        {
          id: 'nm-006a',
          name: '山水沙灘',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '馬公南環線最受歡迎的衝浪與夜光砂海灘。',
          createdAt: '2026-10-14T16:20:00Z',
          knowledge: { active: 22, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-006b',
          name: '豬母水',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '山水里傳統地名「豬母水（Ti-bó-tsuí）」，老一輩澎湖人至今仍普遍使用此台語地名！',
          createdAt: '2026-10-15T10:15:00Z',
          knowledge: { active: 14, passive: 7, unknown: 3 }
        },
        {
          id: 'nm-006c',
          name: '豬母落水',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'scholar',
          note: '民間地名傳說：相傳早年母豬在崖邊被大章魚拖落海而得名，戰後雅化改名「山水」。',
          createdAt: '2026-10-22T13:45:00Z',
          knowledge: { active: 5, passive: 13, unknown: 6 }
        }
      ],
      notes: [
        {
          id: 'nt-006a',
          targetName: '豬母水',
          text: '搭公車或問長輩路時講「豬母水」，在地人馬上會心一笑知道是內行人。',
          status: 'approved',
          contributorRole: 'resident',
          createdAt: '2026-10-23T09:10:00Z'
        }
      ]
    },
    {
      id: 'ph-007',
      lat: 23.53872,
      lon: 119.54352,
      township: '馬公市',
      category: '玄武岩柱／海蝕洞／海蝕平台',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '馬公市', yearsKnown: 30 },
      createdAt: '2026-10-15T09:40:00Z',
      updatedAt: '2026-11-22T16:30:00Z',
      roleCounts: { resident: 7, tourist: 11, scholar: 2, other: 2 },
      names: [
        {
          id: 'nm-007a',
          name: '風櫃洞（風櫃聽濤）',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'resident',
          note: '海浪拍打玄武岩海蝕溝與噴水洞發出如風箱鼓風巨響而得名。',
          createdAt: '2026-10-15T09:40:00Z',
          knowledge: { active: 20, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-007b',
          name: '飛碟涼亭／幽浮涼亭',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'tourist',
          note: '年輕遊客在社群媒體打卡時常直接以純白雙層圓形觀海亭外觀稱呼「風櫃飛碟涼亭」。',
          createdAt: '2026-10-19T11:25:00Z',
          knowledge: { active: 15, passive: 5, unknown: 2 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-008',
      lat: 23.59832,
      lon: 119.67082,
      township: '湖西鄉',
      category: '沙灘／貝殼沙岸／陸連島潮間帶',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 3 },
      createdAt: '2026-10-11T08:30:00Z',
      updatedAt: '2026-11-30T15:00:00Z',
      roleCounts: { resident: 10, tourist: 16, scholar: 4, other: 3 },
      names: [
        {
          id: 'nm-008a',
          name: '奎壁山摩西分海',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '退潮時北寮奎壁山與赤嶼之間會露出約300公尺S形礫石踏浪步道，遊客普遍稱「摩西分海」。',
          createdAt: '2026-10-11T08:30:00Z',
          knowledge: { active: 31, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-008b',
          name: '北寮赤嶼踏浪步道',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '湖西北寮在地居民習慣直稱「奎壁山」或「過赤嶼」。',
          createdAt: '2026-10-13T15:10:00Z',
          knowledge: { active: 14, passive: 12, unknown: 4 }
        },
        {
          id: 'nm-008c',
          name: '龜鼈山',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'scholar',
          note: '清代古稱「龜鼈山」，自海面遠望山丘形似海龜伏臥岸邊，後取諧音雅化為「奎壁山」（澎湖古八景「奎壁聯輝」）。',
          createdAt: '2026-10-21T10:00:00Z',
          knowledge: { active: 5, passive: 16, unknown: 9 }
        }
      ],
      notes: [
        {
          id: 'nt-008a',
          targetName: '奎壁山摩西分海',
          text: '此處是典型的「觀光新造俗稱反超傳統地名」案例，多數外地遊客只記得摩西分海而不一定記得北寮或赤嶼。',
          status: 'approved',
          contributorRole: 'scholar',
          createdAt: '2026-10-24T14:30:00Z'
        }
      ]
    },
    {
      id: 'ph-009',
      lat: 23.55802,
      lon: 119.63972,
      township: '湖西鄉',
      category: '沙灘／貝殼沙岸／陸連島潮間帶',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '湖西鄉', yearsKnown: 26 },
      createdAt: '2026-10-16T10:15:00Z',
      updatedAt: '2026-11-19T10:15:00Z',
      roleCounts: { resident: 6, tourist: 8, scholar: 1, other: 2 },
      names: [
        {
          id: 'nm-009a',
          name: '隘門沙灘',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'resident',
          note: '由珊瑚碎屑與有孔蟲貝殼砂組成的金色沙灘，與林投公園沙灘相連。',
          createdAt: '2026-10-16T10:15:00Z',
          knowledge: { active: 16, passive: 1, unknown: 0 }
        }
      ],
      notes: [
        {
          id: 'nt-009a',
          targetName: '隘門沙灘',
          text: '早年曾因盜採砂石裸露玄武岩，後經李天育老村長長年攔砂復育才重現今日沙灘。',
          status: 'approved',
          contributorRole: 'resident',
          createdAt: '2026-10-19T08:40:00Z'
        }
      ]
    },
    {
      id: 'ph-010',
      lat: 23.57012,
      lon: 119.67882,
      township: '湖西鄉',
      category: '燈塔／砲台／軍事與歷史遺蹟',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 1 },
      createdAt: '2026-10-17T07:20:00Z',
      updatedAt: '2026-11-15T07:20:00Z',
      roleCounts: { resident: 5, tourist: 6, scholar: 2, other: 1 },
      names: [
        {
          id: 'nm-010a',
          name: '菓葉灰窯',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'resident',
          note: '澎湖僅存最具規模的傳統硓𥑮石與牡蠣殼燒製石灰窯遺構，亦以「菓葉觀日」聞名。',
          createdAt: '2026-10-17T07:20:00Z',
          knowledge: { active: 12, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-010b',
          name: '菓葉小古堡',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'tourist',
          note: '因玄武岩砌築圓筒窯體外觀神似歐洲碉堡，遊客常稱「菓葉古堡」。',
          createdAt: '2026-10-20T09:50:00Z',
          knowledge: { active: 8, passive: 4, unknown: 2 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-011',
      lat: 23.58822,
      lon: 119.66692,
      township: '湖西鄉',
      category: '古厝聚落／硓𥑮石建築群',
      status: 'approved',
      environment: 'production',
      createdByRole: 'scholar',
      createdByProfile: { role: 'scholar', researchField: '聚落文化地理' },
      createdAt: '2026-10-18T13:10:00Z',
      updatedAt: '2026-11-21T13:10:00Z',
      roleCounts: { resident: 5, tourist: 7, scholar: 3, other: 1 },
      names: [
        {
          id: 'nm-011a',
          name: '南寮古厝（浮球秘境）',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '保存完整硓𥑮石古厝、魚灶與彩色浮球裝置藝術的農漁村聚落。',
          createdAt: '2026-10-18T13:10:00Z',
          knowledge: { active: 14, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-011b',
          name: '龜壁港社',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'scholar',
          note: '南寮與北寮古合稱「龜壁港社」，後因聚落分居南北而稱南寮、北寮。',
          createdAt: '2026-10-23T15:00:00Z',
          knowledge: { active: 3, passive: 8, unknown: 5 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-012',
      lat: 23.63882,
      lon: 119.54692,
      township: '白沙鄉',
      category: '跨海大橋／道路／步道／自行車道',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '白沙鄉', yearsKnown: 38 },
      createdAt: '2026-10-10T12:00:00Z',
      updatedAt: '2026-11-29T09:00:00Z',
      roleCounts: { resident: 11, tourist: 15, scholar: 3, other: 2 },
      names: [
        {
          id: 'nm-012a',
          name: '澎湖跨海大橋',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '連接白沙島（通梁）與西嶼島（合界）的代表性地標拱門。',
          createdAt: '2026-10-10T12:00:00Z',
          knowledge: { active: 30, passive: 1, unknown: 0 }
        },
        {
          id: 'nm-012b',
          name: '吼門水道／吼門大橋',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '橋下海域即澎湖險流「吼門水道」，船家與海釣客常以「過吼門」稱呼此海域。',
          createdAt: '2026-10-15T16:00:00Z',
          knowledge: { active: 11, passive: 13, unknown: 6 }
        }
      ],
      notes: [
        {
          id: 'nt-012a',
          targetName: '吼門水道／吼門大橋',
          text: '俗諺「一磽、二吼、三西流」，其中「二吼」就是指跨海大橋下暗礁密布、潮流湍急的吼門水道。',
          status: 'approved',
          contributorRole: 'scholar',
          createdAt: '2026-10-18T11:20:00Z'
        }
      ]
    },
    {
      id: 'ph-013',
      lat: 23.65312,
      lon: 119.55532,
      township: '白沙鄉',
      category: '宮廟／石敢當／鎮風塔／信仰地標',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '白沙鄉', yearsKnown: 45 },
      createdAt: '2026-10-12T15:30:00Z',
      updatedAt: '2026-11-17T15:30:00Z',
      roleCounts: { resident: 7, tourist: 9, scholar: 1, other: 2 },
      names: [
        {
          id: 'nm-013a',
          name: '通梁古榕',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '樹齡逾三百年的白榕氣根成林，旁有仙人掌冰一條街。',
          createdAt: '2026-10-12T15:30:00Z',
          knowledge: { active: 18, passive: 1, unknown: 0 }
        },
        {
          id: 'nm-013b',
          name: '保安宮大榕樹下',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '通梁村民日常聚會聊天直接稱「宮口大樹腳」。',
          createdAt: '2026-10-19T14:00:00Z',
          knowledge: { active: 9, passive: 7, unknown: 3 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-014',
      lat: 23.66912,
      lon: 119.57352,
      township: '白沙鄉',
      category: '漁港／碼頭／渡船頭／海堤',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 2 },
      createdAt: '2026-10-14T09:10:00Z',
      updatedAt: '2026-11-27T17:45:00Z',
      roleCounts: { resident: 8, tourist: 13, scholar: 3, other: 1 },
      names: [
        {
          id: 'nm-014a',
          name: '澎湖天堂路',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '蜿蜒入海的廢棄石造堤防，漲潮時宛如走向蔚藍大海的天堂路。',
          createdAt: '2026-10-14T09:10:00Z',
          knowledge: { active: 22, passive: 2, unknown: 1 }
        },
        {
          id: 'nm-014b',
          name: '後寮東港舊碼頭',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '後寮村在地原名，早年為東側避風泊船舊突堤，因泥沙淤積荒廢後意外成為打卡景點。',
          createdAt: '2026-10-16T13:20:00Z',
          knowledge: { active: 11, passive: 9, unknown: 5 }
        }
      ],
      notes: [
        {
          id: 'nt-014a',
          targetName: '澎湖天堂路',
          text: '網路社群命名帶動地方再生的代表案例，Google 地圖與路標後來也增列「後寮天堂路」。',
          status: 'approved',
          contributorRole: 'scholar',
          createdAt: '2026-10-22T10:15:00Z'
        }
      ]
    },
    {
      id: 'ph-015',
      lat: 23.73352,
      lon: 119.61302,
      township: '白沙鄉',
      category: '沙灘／貝殼沙岸／陸連島潮間帶',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '白沙鄉', yearsKnown: 33 },
      createdAt: '2026-10-18T08:50:00Z',
      updatedAt: '2026-11-20T08:50:00Z',
      roleCounts: { resident: 6, tourist: 8, scholar: 2, other: 1 },
      names: [
        {
          id: 'nm-015a',
          name: '吉貝沙尾',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '吉貝嶼南端受海流堆積延伸逾數百公尺的貝殼沙嘴。',
          createdAt: '2026-10-18T08:50:00Z',
          knowledge: { active: 16, passive: 1, unknown: 0 }
        },
        {
          id: 'nm-015b',
          name: '沙尾仔',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '吉貝島民口語稱「沙尾仔（Sua-bué-á）」。',
          createdAt: '2026-10-21T16:10:00Z',
          knowledge: { active: 9, passive: 5, unknown: 3 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-016',
      lat: 23.78722,
      lon: 119.60032,
      township: '白沙鄉',
      category: '燈塔／砲台／軍事與歷史遺蹟',
      status: 'approved',
      environment: 'production',
      createdByRole: 'other',
      createdByProfile: { role: 'other', roleDetail: '北海快艇船長' },
      createdAt: '2026-10-19T09:00:00Z',
      updatedAt: '2026-11-12T09:00:00Z',
      roleCounts: { resident: 5, tourist: 4, scholar: 2, other: 3 },
      names: [
        {
          id: 'nm-016a',
          name: '目斗嶼燈塔',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '澎湖最北端島嶼上的黑白橫紋鑄鐵燈塔。',
          createdAt: '2026-10-19T09:00:00Z',
          knowledge: { active: 12, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-016b',
          name: '北島／北島燈塔',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'other',
          note: '澎湖漁民與船家習慣稱目斗嶼為「北島（Pak-tó）」，因位於澎湖群島最北端暗礁海域。',
          createdAt: '2026-10-20T18:20:00Z',
          knowledge: { active: 7, passive: 5, unknown: 2 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-017',
      lat: 23.59942,
      lon: 119.51652,
      township: '西嶼鄉',
      category: '玄武岩柱／海蝕洞／海蝕平台',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 2 },
      createdAt: '2026-10-11T14:20:00Z',
      updatedAt: '2026-11-28T11:30:00Z',
      roleCounts: { resident: 7, tourist: 13, scholar: 3, other: 2 },
      names: [
        {
          id: 'nm-017a',
          name: '池東大菓葉玄武岩',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '雨後前方凹地積水可拍出柱狀玄武岩完整倒影，是西嶼必訪地景。',
          createdAt: '2026-10-11T14:20:00Z',
          knowledge: { active: 23, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-017b',
          name: '大菓葉舊碼頭石壁',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '日治時期為闢建大菓葉往馬公交通船碼頭挖土取石時，意外出土整片柱狀節理玄武岩壁。',
          createdAt: '2026-10-17T10:30:00Z',
          knowledge: { active: 8, passive: 10, unknown: 5 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-018',
      lat: 23.60562,
      lon: 119.52002,
      township: '西嶼鄉',
      category: '古厝聚落／硓𥑮石建築群',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '西嶼鄉', yearsKnown: 40 },
      createdAt: '2026-10-12T13:40:00Z',
      updatedAt: '2026-11-24T13:40:00Z',
      roleCounts: { resident: 8, tourist: 10, scholar: 4, other: 1 },
      names: [
        {
          id: 'nm-018a',
          name: '二崁聚落（二崁古厝）',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '國內第一個傳統聚落保存區，陳家古厝、杏仁茶與褒歌館所在地。',
          createdAt: '2026-10-12T13:40:00Z',
          knowledge: { active: 21, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-018b',
          name: '二崁（兩崁間低地）',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'scholar',
          note: '澎湖地名中的「崁」指高起崖坡，聚落位處南北兩道高地（崁）夾峙的低緩谷地以避東北季風，故名二崁。',
          createdAt: '2026-10-22T11:00:00Z',
          knowledge: { active: 7, passive: 11, unknown: 4 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-019',
      lat: 23.65402,
      lon: 119.51622,
      township: '西嶼鄉',
      category: '玄武岩柱／海蝕洞／海蝕平台',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 3 },
      createdAt: '2026-10-13T15:00:00Z',
      updatedAt: '2026-11-25T15:00:00Z',
      roleCounts: { resident: 7, tourist: 11, scholar: 2, other: 2 },
      names: [
        {
          id: 'nm-019a',
          name: '小門鯨魚洞',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '小門嶼北岸玄武岩海蝕拱門，外型酷似巨鯨擱淺岸邊，入口街區以小管麵線聞名。',
          createdAt: '2026-10-13T15:00:00Z',
          knowledge: { active: 20, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-019b',
          name: '小門海蝕拱門（籠孔）',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '老一輩小門居民亦稱海蝕穿洞為「籠孔」。',
          createdAt: '2026-10-24T09:30:00Z',
          knowledge: { active: 5, passive: 9, unknown: 6 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-020',
      lat: 23.56472,
      lon: 119.48012,
      township: '西嶼鄉',
      category: '漁港／碼頭／渡船頭／海堤',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '西嶼鄉', yearsKnown: 29 },
      createdAt: '2026-10-15T18:10:00Z',
      updatedAt: '2026-11-29T19:00:00Z',
      roleCounts: { resident: 9, tourist: 12, scholar: 2, other: 2 },
      names: [
        {
          id: 'nm-020a',
          name: '外垵漁港',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'resident',
          note: '澎湖漁業相當興盛的深水漁港，元宵外垵溫王宮漁火燈海極為壯觀。',
          createdAt: '2026-10-15T18:10:00Z',
          knowledge: { active: 22, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-020b',
          name: '三仙塔／澎湖小希臘',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'tourist',
          note: '從西側高地「外垵三仙塔」往下俯瞰依山而建的漁村房舍，遊客常稱「外垵小希臘」或「小聖托里尼」。',
          createdAt: '2026-10-18T17:45:00Z',
          knowledge: { active: 16, passive: 6, unknown: 2 }
        }
      ],
      notes: [
        {
          id: 'nt-020a',
          targetName: '三仙塔／澎湖小希臘',
          text: '三仙塔本身是鎮風止煞、祈求男丁與出海平安的石敢當石塔信仰地景。',
          status: 'approved',
          contributorRole: 'scholar',
          createdAt: '2026-10-25T11:10:00Z'
        }
      ]
    },
    {
      id: 'ph-021',
      lat: 23.56212,
      lon: 119.46942,
      township: '西嶼鄉',
      category: '燈塔／砲台／軍事與歷史遺蹟',
      status: 'approved',
      environment: 'production',
      createdByRole: 'scholar',
      createdByProfile: { role: 'scholar', researchField: '海洋史與航道地名' },
      createdAt: '2026-10-16T16:30:00Z',
      updatedAt: '2026-11-18T16:30:00Z',
      roleCounts: { resident: 6, tourist: 7, scholar: 4, other: 1 },
      names: [
        {
          id: 'nm-021a',
          name: '漁翁島燈塔（西嶼燈塔）',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '台灣最古老燈塔源頭（清乾隆43年西嶼塔燈），純白園區可遠眺西流海域。',
          createdAt: '2026-10-16T16:30:00Z',
          knowledge: { active: 16, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-021b',
          name: '西嶼塔燈',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'scholar',
          note: '1778年興建七級石塔燃燈指引廈門與台灣間橫渡黑水溝船隻，碑記原稱「西嶼塔燈」。',
          createdAt: '2026-10-20T14:50:00Z',
          knowledge: { active: 4, passive: 10, unknown: 4 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-022',
      lat: 23.59982,
      lon: 119.50282,
      township: '西嶼鄉',
      category: '玄武岩柱／海蝕洞／海蝕平台',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 2 },
      createdAt: '2026-10-19T15:20:00Z',
      updatedAt: '2026-11-22T15:20:00Z',
      roleCounts: { resident: 6, tourist: 10, scholar: 2, other: 1 },
      names: [
        {
          id: 'nm-022a',
          name: '池西岩瀑',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '彎曲節理玄武岩柱如萬馬奔騰飛瀑傾瀉入海。',
          createdAt: '2026-10-19T15:20:00Z',
          knowledge: { active: 16, passive: 2, unknown: 1 }
        },
        {
          id: 'nm-022b',
          name: '九孔瀑布',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '因岩壁正下方海蝕平台設有廢棄九孔養殖池格網，在地人與攝影客常直稱「九孔瀑布」。',
          createdAt: '2026-10-21T12:10:00Z',
          knowledge: { active: 13, passive: 4, unknown: 2 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-023',
      lat: 23.37462,
      lon: 119.49632,
      township: '望安鄉',
      category: '古厝聚落／硓𥑮石建築群',
      status: 'approved',
      environment: 'production',
      createdByRole: 'scholar',
      createdByProfile: { role: 'scholar', researchField: '傳統建築與地名學' },
      createdAt: '2026-10-14T11:00:00Z',
      updatedAt: '2026-11-25T11:00:00Z',
      roleCounts: { resident: 7, tourist: 6, scholar: 5, other: 1 },
      names: [
        {
          id: 'nm-023a',
          name: '望安花宅聚落',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'scholar',
          note: '曾入選世界百大瀕危紀念遺址，周圍山丘環繞中央突起小丘宛如花心，古稱「花宅」。',
          createdAt: '2026-10-14T11:00:00Z',
          knowledge: { active: 15, passive: 3, unknown: 1 }
        },
        {
          id: 'nm-023b',
          name: '中社古厝',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'tourist',
          note: '戰後因位居望安島中央改行政村名為「中社村」，觀光指標常見「中社古厝（花宅）」。',
          createdAt: '2026-10-17T13:30:00Z',
          knowledge: { active: 12, passive: 5, unknown: 2 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-024',
      lat: 23.22062,
      lon: 119.44552,
      township: '七美鄉',
      category: '石滬／潮間帶傳統漁業設施',
      status: 'approved',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '七美鄉', yearsKnown: 48 },
      createdAt: '2026-10-10T09:00:00Z',
      updatedAt: '2026-11-30T16:40:00Z',
      roleCounts: { resident: 12, tourist: 18, scholar: 5, other: 3 },
      names: [
        {
          id: 'nm-024a',
          name: '雙心石滬',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '由內外兩座心形滬房疊砌而成的玄武岩及珊瑚礁石滬，為澎湖最具代表性國際觀光意象。',
          createdAt: '2026-10-10T09:00:00Z',
          knowledge: { active: 36, passive: 2, unknown: 0 }
        },
        {
          id: 'nm-024b',
          name: '頂隙滬',
          usage: 'active',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '七美東湖村（頂隙）在地原名「頂隙滬（Tíng-khiah-hōo）」，顏恭師傅於1937年修築新舊兩滬相連，原為捕魚生計而非刻意造景。',
          createdAt: '2026-10-11T10:20:00Z',
          knowledge: { active: 14, passive: 15, unknown: 9 }
        }
      ],
      notes: [
        {
          id: 'nt-024a',
          targetName: '頂隙滬',
          text: '七美居民談起巡滬抓魚時稱「頂隙滬」，對外迎賓導覽才稱「雙心石滬」，是極具代表性的雙層地名記憶。',
          status: 'approved',
          contributorRole: 'scholar',
          createdAt: '2026-10-15T14:00:00Z'
        }
      ]
    },
    {
      id: 'ph-025',
      lat: 23.21052,
      lon: 119.44652,
      township: '七美鄉',
      category: '玄武岩柱／海蝕洞／海蝕平台',
      status: 'approved',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 2 },
      createdAt: '2026-10-15T11:20:00Z',
      updatedAt: '2026-11-23T11:20:00Z',
      roleCounts: { resident: 5, tourist: 10, scholar: 2, other: 1 },
      names: [
        {
          id: 'nm-025a',
          name: '小台灣',
          usage: 'active',
          isPrimary: true,
          status: 'approved',
          contributorRole: 'tourist',
          note: '七美東岸牛姆坪海蝕平台，退潮時輪廓激似台灣本島與龜山島。',
          createdAt: '2026-10-15T11:20:00Z',
          knowledge: { active: 17, passive: 1, unknown: 0 }
        },
        {
          id: 'nm-025b',
          name: '牛姆坪海蝕平台',
          usage: 'passive',
          isPrimary: false,
          status: 'approved',
          contributorRole: 'resident',
          note: '位於牛姆坪海灣北側崖下。',
          createdAt: '2026-10-19T10:00:00Z',
          knowledge: { active: 7, passive: 8, unknown: 3 }
        }
      ],
      notes: []
    },
    // --- Pending Review Items (Demonstrating Requirement #1 & #2 Moderation Queue!) ---
    {
      id: 'ph-026',
      lat: 23.58262,
      lon: 119.57862,
      township: '馬公市',
      category: '古厝聚落／硓𥑮石建築群',
      status: 'pending',
      environment: 'production',
      createdByRole: 'resident',
      createdByProfile: { role: 'resident', residenceTownship: '馬公市', yearsKnown: 31, education: '大學／專科' },
      createdAt: '2026-12-03T06:30:00Z',
      updatedAt: '2026-12-03T06:30:00Z',
      roleCounts: { resident: 2, tourist: 0, scholar: 0, other: 0 },
      names: [
        {
          id: 'nm-026a',
          name: '西衛手工麵線曬場',
          usage: 'active',
          isPrimary: true,
          status: 'pending',
          contributorRole: 'resident',
          note: '晴天上午西衛里聚落三合院埕前會架起整排白色手工麵線波浪架，遊客常來拍攝光影。',
          createdAt: '2026-12-03T06:30:00Z',
          knowledge: { active: 2, passive: 0, unknown: 0 }
        },
        {
          id: 'nm-026b',
          name: '西衛社內曬麵埕',
          usage: 'active',
          isPrimary: false,
          status: 'pending',
          contributorRole: 'resident',
          note: '西衛居民日常稱呼。',
          createdAt: '2026-12-03T06:32:00Z',
          knowledge: { active: 2, passive: 0, unknown: 0 }
        }
      ],
      notes: []
    },
    {
      id: 'ph-027',
      lat: 23.60125,
      lon: 119.51125,
      township: '西嶼鄉',
      category: '玄武岩柱／海蝕洞／海蝕平台',
      status: 'pending',
      environment: 'production',
      createdByRole: 'tourist',
      createdByProfile: { role: 'tourist', visitCount: 3, education: '大學／專科' },
      createdAt: '2026-12-03T13:15:00Z',
      updatedAt: '2026-12-03T13:15:00Z',
      roleCounts: { resident: 0, tourist: 2, scholar: 0, other: 0 },
      names: [
        {
          id: 'nm-027a',
          name: '三石壁（池西玄武岩秘境）',
          usage: 'active',
          isPrimary: true,
          status: 'pending',
          contributorRole: 'tourist',
          note: '位於大菓葉與池西岩瀑小徑中間的隱密水池玄武岩峽谷，IG上稱為三石壁秘境。',
          createdAt: '2026-12-03T13:15:00Z',
          knowledge: { active: 2, passive: 0, unknown: 0 }
        }
      ],
      notes: [
        {
          id: 'nt-027a',
          targetName: '三石壁（池西玄武岩秘境）',
          text: '原本是廢棄採石場積水形成的雙池玄武岩柱景觀。',
          status: 'pending',
          contributorRole: 'tourist',
          createdAt: '2026-12-03T13:16:00Z'
        }
      ]
    },
    {
      id: 'ph-028',
      lat: 23.48922,
      lon: 119.51622,
      township: '馬公市',
      category: '山丘／高地／自然觀景處',
      status: 'pending',
      environment: 'production',
      createdByRole: 'scholar',
      createdByProfile: { role: 'scholar', researchField: '海洋考古與島嶼地景', education: '碩博士' },
      createdAt: '2026-12-04T02:10:00Z',
      updatedAt: '2026-12-04T02:10:00Z',
      roleCounts: { resident: 0, tourist: 0, scholar: 1, other: 0 },
      names: [
        {
          id: 'nm-028a',
          name: '虎井西山北回歸線追日大道（沉城觀測點）',
          usage: 'active',
          isPrimary: true,
          status: 'pending',
          contributorRole: 'scholar',
          note: '虎井嶼西山高地，北回歸線23.5度經過之島嶼地標，亦相傳為清代澎湖古八景「虎井澄淵／虎井沉城」遠眺位置。',
          createdAt: '2026-12-04T02:10:00Z',
          knowledge: { active: 1, passive: 0, unknown: 0 }
        }
      ],
      notes: []
    }
  ];

  return {
    PLACE_CATEGORY_GROUPS,
    RESPONDENT_ROLES,
    INITIAL_PLACES
  };
});
