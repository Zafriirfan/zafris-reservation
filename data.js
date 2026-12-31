/* Restaurant data, spaces, menu highlights, and initial seed reservations */
(function (global) {
  'use strict';

  var RESTAURANT = {
    name: "Zafri's Reservation",
    tagline: 'Wood-fired seasonal dining',
    address: '418 Alder Street, Portland, OR 97205',
    phone: '(503) 555-0194',
    email: 'reservations@zafrisreservation.example',
    hours: 'Tue – Sun · 5:00 PM – 10:30 PM',
    closedNote: 'Closed Mondays for cellar & larder prep',
    parkingNote: 'Complimentary valet after 5:30 PM at Alder & 4th',
    tastingPricePerGuest: 95
  };

  var SEATING_AREAS = [
    {
      id: 'main',
      name: 'Main Dining Room',
      shortName: 'Main Room',
      capacityPerSlot: 20,
      minParty: 1,
      maxParty: 8,
      ambiance: 'Warm candlelight & oak tables',
      noise: 'Lively hum',
      description: 'Heart of the dining room overlooking the white-oak hearth and candlelit plaster walls.'
    },
    {
      id: 'counter',
      name: "Chef's Counter",
      shortName: 'Counter',
      capacityPerSlot: 8,
      minParty: 1,
      maxParty: 4,
      ambiance: 'Front-row hearth theatre',
      noise: 'Energetic',
      description: 'Eight marble stools along the open fire pass with direct conversation and tastes from the kitchen.'
    },
    {
      id: 'patio',
      name: 'Garden Patio',
      shortName: 'Patio',
      capacityPerSlot: 12,
      minParty: 2,
      maxParty: 8,
      ambiance: 'Heated pergola & lanterns',
      noise: 'Relaxed',
      description: 'Covered courtyard lined with rosemary planters, overhead wool blankets, and radiant heat lamps.'
    },
    {
      id: 'cellar',
      name: 'Wine Cellar Booth',
      shortName: 'Cellar',
      capacityPerSlot: 10,
      minParty: 2,
      maxParty: 10,
      ambiance: 'Intimate stone alcove',
      noise: 'Quiet',
      description: 'Semi-private banquette framed by low-intervention bottles, ideal for anniversaries and unhurried dinners.'
    }
  ];

  var TIME_SLOTS = [
    '17:00',
    '17:30',
    '18:00',
    '18:30',
    '19:00',
    '19:30',
    '20:00',
    '20:30',
    '21:00',
    '21:30'
  ];

  var EXPERIENCES = [
    {
      id: 'alacarte',
      name: 'À la Carte Dinner',
      priceLabel: 'Menu pricing',
      description: 'Order freely from our wood-fired seasonal menu and natural wine list.'
    },
    {
      id: 'tasting',
      name: "Chef's 5-Course Tasting",
      priceLabel: '$95 / guest',
      description: 'A paced progression of five ember-kissed courses. Wine pairing available at the table.'
    }
  ];

  var OCCASIONS = [
    'None',
    'Birthday',
    'Anniversary',
    'Date Night',
    'Celebration',
    'Business Dinner'
  ];

  var DIETARY_OPTIONS = [
    'Vegetarian',
    'Vegan',
    'Gluten-Free',
    'Dairy-Free',
    'Nut Allergy',
    'Shellfish Allergy'
  ];

  var MENU_CATEGORIES = [
    {
      id: 'starters',
      label: 'Starters',
      items: [
        {
          name: 'Blistered Country Sourdough',
          price: '$11',
          description: 'Cultured smoked sea-salt butter, rosemary honey, roasted garlic confit.',
          tags: ['V']
        },
        {
          name: 'Charred Heirloom Carrots',
          price: '$16',
          description: 'Whipped herb labneh, pistachio dukkah, charred tangerine oil, dill.',
          tags: ['V', 'GF']
        },
        {
          name: 'Pacific Halibut Crudo',
          price: '$22',
          description: 'White soy, shaved fennel, green apple aguachile, pickled mustard seed.',
          tags: ['GF']
        },
        {
          name: 'Wood-Roasted Maitake',
          price: '$19',
          description: 'Black garlic emulsion, crispy shallot, thyme jus, puffed wild rice.',
          tags: ['VG', 'GF']
        }
      ]
    },
    {
      id: 'mains',
      label: 'Wood-Fired Mains',
      items: [
        {
          name: 'Dry-Aged Duck Breast',
          price: '$42',
          description: 'Black mission figs, juniper duck jus, parsnip purée, charred endive.',
          tags: ['GF']
        },
        {
          name: 'Wild King Salmon',
          price: '$38',
          description: 'Cedar-plank roasted, sunchoke velvet, trout roe beurre blanc, sea beans.',
          tags: ['GF']
        },
        {
          name: 'Hearth-Seared Ribeye (for Two)',
          price: '$94',
          description: '24oz prime cut over white oak, tallow potatoes, green peppercorn bordelaise.',
          tags: ['GF']
        },
        {
          name: 'Saffron Chestnut Agnolotti',
          price: '$31',
          description: 'Brown butter, roasted delicata squash, crisp sage, aged pecorino.',
          tags: ['V']
        }
      ]
    },
    {
      id: 'desserts',
      label: 'Desserts',
      items: [
        {
          name: 'Burnt Honey Basque Cheesecake',
          price: '$14',
          description: 'Cardamom cream, toasted buckwheat crunch, roasted orchard pear.',
          tags: ['V', 'GF']
        },
        {
          name: 'Dark Chocolate & Ember Oil',
          price: '$15',
          description: '72% ganache, smoked Maldon salt, blood orange sorbet, olive oil crisp.',
          tags: ['VG', 'GF']
        },
        {
          name: 'Applewood Pear Galette',
          price: '$13',
          description: 'Flaky spelt crust, salted caramel, tahini vanilla bean gelato.',
          tags: ['V']
        }
      ]
    },
    {
      id: 'drinks',
      label: 'Cellar & Zero-Proof',
      items: [
        {
          name: 'Smoked Rosemary Negroni',
          price: '$17',
          description: 'Dry gin, bitter aperitivo, sweet vermouth, charred rosemary smoke.',
          tags: []
        },
        {
          name: 'Willamette Valley Pinot Noir',
          price: '$18 / $78',
          description: 'Wild cherry, forest floor, silky tannin, small-lot 2022 vintage.',
          tags: ['VG']
        },
        {
          name: 'Yuzu & Thyme Spritz (Zero-Proof)',
          price: '$11',
          description: 'Fresh yuzu juice, botanical verjus, lemon thyme syrup, crisp tonic.',
          tags: ['VG', 'GF']
        },
        {
          name: 'Black Fig & Hibiscus Tonic (Zero-Proof)',
          price: '$12',
          description: 'Steeped hibiscus, roasted fig shrub, ginger heat, cracked pink pepper.',
          tags: ['VG', 'GF']
        }
      ]
    }
  ];

  function toIsoDate(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, '0');
    var d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function buildSeedReservations() {
    var today = new Date();
    var todayIso = toIsoDate(today);
    var tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    var tomorrowIso = toIsoDate(tomorrow);

    return [
      {
        id: 'seed-1',
        code: 'ZR-482M',
        status: 'confirmed',
        date: todayIso,
        time: '19:00',
        partySize: 2,
        areaId: 'counter',
        experienceId: 'tasting',
        guestName: 'Elena Vance',
        email: 'elena.vance@example.com',
        phone: '(503) 555-0142',
        occasion: 'Anniversary',
        dietary: ['Gluten-Free'],
        requests: 'Corner stools near the wood fire if possible.',
        createdAt: new Date(today.getTime() - 86400000 * 2).toISOString(),
        isSample: true
      },
      {
        id: 'seed-2',
        code: 'ZR-917R',
        status: 'confirmed',
        date: tomorrowIso,
        time: '20:00',
        partySize: 4,
        areaId: 'cellar',
        experienceId: 'alacarte',
        guestName: 'Marcus Chen',
        email: 'marcus.chen@example.com',
        phone: '(503) 555-0188',
        occasion: 'Birthday',
        dietary: ['Nut Allergy'],
        requests: 'Bringing one bottle of vintage champagne to share.',
        createdAt: new Date(today.getTime() - 86400000).toISOString(),
        isSample: true
      }
    ];
  }

  /* Deterministic background house bookings so availability feels realistic */
  function getBaseBookedSeats(dateIso, time, areaId) {
    var seedStr = dateIso + '|' + time + '|' + areaId;
    var hash = 0;
    for (var i = 0; i < seedStr.length; i++) {
      hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);
      hash = hash & hash;
    }
    hash = Math.abs(hash);

    var area = SEATING_AREAS.find(function (a) { return a.id === areaId; });
    if (!area) return 0;
    var cap = area.capacityPerSlot;

    /* Peak evening slots (19:00 - 20:00) are naturally busier */
    var isPeak = time === '19:00' || time === '19:30' || time === '20:00';
    var isShoulder = time === '18:00' || time === '18:30' || time === '20:30';

    /* Weekend (Fri/Sat/Sun) bump */
    var parts = dateIso.split('-');
    var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var day = dt.getDay();
    var isWeekend = day === 0 || day === 5 || day === 6;

    var ratio;
    if (isPeak) {
      ratio = isWeekend ? 0.85 : 0.72;
    } else if (isShoulder) {
      ratio = isWeekend ? 0.62 : 0.45;
    } else {
      ratio = isWeekend ? 0.35 : 0.2;
    }

    var jitter = ((hash % 5) - 2) * 0.08;
    var seats = Math.round(cap * Math.max(0.05, Math.min(1, ratio + jitter)));

    /* Guarantee at least one inviting waitlist slot at 19:30 on peak evenings */
    if (time === '19:30' && areaId === 'counter') {
      return cap;
    }
    if (time === '19:30' && areaId === 'main' && isWeekend) {
      return cap;
    }
    return Math.min(cap, Math.max(0, seats));
  }

  global.ZAFRI_DATA = {
    RESTAURANT: RESTAURANT,
    SEATING_AREAS: SEATING_AREAS,
    TIME_SLOTS: TIME_SLOTS,
    EXPERIENCES: EXPERIENCES,
    OCCASIONS: OCCASIONS,
    DIETARY_OPTIONS: DIETARY_OPTIONS,
    MENU_CATEGORIES: MENU_CATEGORIES,
    buildSeedReservations: buildSeedReservations,
    getBaseBookedSeats: getBaseBookedSeats,
    toIsoDate: toIsoDate
  };
})(window);
