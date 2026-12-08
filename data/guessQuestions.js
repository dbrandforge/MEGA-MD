const rows = [
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian rice dish is commonly cooked with tomatoes, pepper and spices?",
    "Jollof rice",
    [
      "jollof"
    ],
    [
      "It is a party favourite.",
      "It is often served with fried plantain."
    ]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian soup is made with ground melon seeds?",
    "Egusi soup",
    [
      "egusi"
    ],
    [
      "It is popular across Nigeria.",
      "Its key ingredient is melon seed."
    ]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "What is the name of the Nigerian bean cake commonly eaten with pap?",
    "Akara",
    [
      "bean cake"
    ],
    [
      "It is deep-fried.",
      "Its main ingredient is blended beans."
    ]
  ],
  [
    "easy",
    "ingredient",
    "nigeria",
    "What is the common Nigerian name for the small, very hot pepper also called Scotch bonnet?",
    "Ata rodo",
    [
      "rodo",
      "scotch bonnet"
    ],
    [
      "It is used in pepper soup and stew.",
      "It is a hot pepper."
    ]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian singer released the global hit song Calm Down?",
    "Rema",
    [
      "divine ikubor"
    ],
    [
      "He is an Afrobeats artist from Benin City.",
      "His stage name has four letters."
    ]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian singer is popularly known as the African Giant?",
    "Burna Boy",
    [
      "burnaboy",
      "damini ogulu"
    ],
    [
      "He released the album African Giant.",
      "His real name is Damini Ogulu."
    ]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian singer is known for the hit song Essence featuring Tems?",
    "Wizkid",
    [
      "ayodeji balogun",
      "big wiz"
    ],
    [
      "He is also known as Starboy.",
      "His real name is Ayodeji Balogun."
    ]
  ],
  [
    "easy",
    "state",
    "nigeria",
    "Which Nigerian state is popularly called the State of Harmony?",
    "Kwara State",
    [
      "kwara"
    ],
    [
      "Its capital is Ilorin.",
      "The nickname refers to harmony."
    ]
  ],
  [
    "easy",
    "city",
    "nigeria",
    "Which Nigerian city is home to the Murtala Muhammed International Airport?",
    "Lagos",
    [
      "lagos city"
    ],
    [
      "It is Nigeria’s largest commercial centre.",
      "The airport is named after a former head of state."
    ]
  ],
  [
    "easy",
    "car",
    "nigeria",
    "Which Japanese car brand makes the Corolla and Camry?",
    "Toyota",
    [
      "toyota motor"
    ],
    [
      "It is common on Nigerian roads.",
      "Think Corolla."
    ]
  ],
  [
    "easy",
    "country",
    "international",
    "Which country is home to the Eiffel Tower?",
    "France",
    [
      "french republic"
    ],
    [
      "Its capital is Paris.",
      "The landmark stands in Paris."
    ]
  ],
  [
    "easy",
    "country",
    "international",
    "Which country has Tokyo as its capital?",
    "Japan",
    [
      "nippon"
    ],
    [
      "It is an island country in East Asia.",
      "Its capital is Tokyo."
    ]
  ],
  [
    "normal",
    "food",
    "nigeria",
    "Which Nigerian soup is popularly prepared with waterleaf and fluted pumpkin leaves?",
    "Edikang ikong",
    [
      "edikang-ikong"
    ],
    [
      "It is associated with the Efik and Ibibio people.",
      "It is a rich vegetable soup from Cross River and Akwa Ibom."
    ]
  ],
  [
    "normal",
    "ingredient",
    "nigeria",
    "What is the name of the fermented locust bean seasoning used in many Nigerian soups?",
    "Iru",
    [
      "dawadawa"
    ],
    [
      "It has a strong aroma.",
      "It is made by fermenting locust beans."
    ]
  ],
  [
    "normal",
    "ingredient",
    "nigeria",
    "Which seed is traditionally used to thicken and flavour ogbono soup?",
    "Ogbono seed",
    [
      "wild mango seed",
      "dika nut"
    ],
    [
      "It produces a characteristic draw.",
      "It comes from the African bush mango tree."
    ]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "Which Nigerian state is nicknamed the Centre of Excellence?",
    "Lagos State",
    [
      "lagos"
    ],
    [
      "It is a major economic hub.",
      "Its capital is Ikeja."
    ]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "Which Nigerian state is known as the Coal City State?",
    "Enugu State",
    [
      "enugu"
    ],
    [
      "Its capital shares the state’s name.",
      "Coal mining shaped its history."
    ]
  ],
  [
    "normal",
    "city",
    "nigeria",
    "Which city is the capital of Kaduna State?",
    "Kaduna",
    [
      "kaduna city"
    ],
    [
      "It is an important northern Nigerian centre.",
      "The city shares its name with its state."
    ]
  ],
  [
    "normal",
    "artist",
    "nigeria",
    "Which Nigerian singer is known for the song Duduke?",
    "Simi",
    [
      "simisola kosoko"
    ],
    [
      "She is married to Adekunle Gold.",
      "Her full first name is Simisola."
    ]
  ],
  [
    "normal",
    "movie",
    "nigeria",
    "Which Nigerian filmmaker directed The Wedding Party and King of Boys?",
    "Kemi Adetiba",
    [
      "kemi"
    ],
    [
      "She is a Nigerian film director.",
      "Both films are Nollywood productions."
    ]
  ],
  [
    "normal",
    "country",
    "international",
    "Which country is home to the ancient city of Petra?",
    "Jordan",
    [
      "hashemite kingdom of jordan"
    ],
    [
      "It is in the Middle East.",
      "Petra is famous for rock-cut architecture."
    ]
  ],
  [
    "normal",
    "car",
    "international",
    "Which German carmaker produces the 3 Series and X5?",
    "BMW",
    [
      "bayerische motoren werke"
    ],
    [
      "Its logo is circular and blue-white.",
      "Its initials stand for Bayerische Motoren Werke."
    ]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian environmental activist and writer was executed in 1995 after campaigning against oil pollution in Ogoniland?",
    "Ken Saro-Wiwa",
    [
      "kenule beeson saro-wiwa",
      "saro wiwa"
    ],
    [
      "He was a member of the Ogoni people.",
      "He founded MOSOP."
    ]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "What was the name of the 1914 colonial merger of the Northern and Southern Protectorates?",
    "Amalgamation of Nigeria",
    [
      "1914 amalgamation",
      "nigerian amalgamation"
    ],
    [
      "It happened under Lord Lugard.",
      "It created the colonial entity called Nigeria."
    ]
  ],
  [
    "hard",
    "state",
    "nigeria",
    "Which Nigerian state was created in 1991 from the old Gongola State and has Yola as its capital?",
    "Adamawa State",
    [
      "adamawa"
    ],
    [
      "It is in northeastern Nigeria.",
      "Its capital is Yola."
    ]
  ],
  [
    "hard",
    "artist",
    "nigeria",
    "Which Nigerian musician released the 1982 album Juju Music internationally?",
    "King Sunny Adé",
    [
      "king sunny ade",
      "sunday adeniyi"
    ],
    [
      "He is a pioneer of modern juju music.",
      "His surname is Adé."
    ]
  ],
  [
    "hard",
    "landmark",
    "nigeria",
    "Which UNESCO World Heritage Site in Osun State is a sacred forest associated with the goddess Osun?",
    "Osun-Osogbo Sacred Grove",
    [
      "osogbo sacred grove",
      "osun osogbo grove"
    ],
    [
      "It is near Osogbo.",
      "It is a sacred Yoruba landscape."
    ]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian novelist wrote Half of a Yellow Sun?",
    "Chimamanda Ngozi Adichie",
    [
      "chimamanda adichie"
    ],
    [
      "The novel is partly set during the Nigerian Civil War.",
      "She also wrote Americanah."
    ]
  ],
  [
    "hard",
    "city",
    "nigeria",
    "Which city is the capital of Kebbi State?",
    "Birnin Kebbi",
    [
      "birnin kebbi city"
    ],
    [
      "It is in northwestern Nigeria.",
      "Its name contains the state name."
    ]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian writer authored Things Fall Apart?",
    "Chinua Achebe",
    [
      "achebe",
      "albert chinualumogu achebe"
    ],
    [
      "He was an influential Igbo novelist.",
      "The book was published in 1958."
    ]
  ],
  [
    "hard",
    "country",
    "international",
    "Which country was formerly known as Ceylon?",
    "Sri Lanka",
    [
      "ceylon"
    ],
    [
      "It is an island nation south of India.",
      "Its former name began with C."
    ]
  ],
  [
    "hard",
    "personality",
    "international",
    "Which South African leader spent 27 years in prison before becoming president in 1994?",
    "Nelson Mandela",
    [
      "mandela"
    ],
    [
      "He was a central figure in the anti-apartheid movement.",
      "He became South Africa’s first Black president."
    ]
  ],
  [
    "extreme",
    "landmark",
    "nigeria",
    "Which archaeological site in Anambra State is associated with an ancient Igbo culture known for sophisticated bronze artefacts?",
    "Igbo-Ukwu",
    [
      "igbo ukwu"
    ],
    [
      "Its finds include elaborate cast-bronze objects.",
      "The site shares its name with a town in Anambra."
    ]
  ],
  [
    "extreme",
    "language",
    "nigeria",
    "Which Nigerian language is also called Izon and is spoken by many Ijaw communities in the Niger Delta?",
    "Ijaw",
    [
      "izon",
      "ijaw language"
    ],
    [
      "It is associated with the Niger Delta.",
      "Izon is another name used for it."
    ]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian woman mathematician became the first female vice-chancellor of a Nigerian university, at the University of Benin?",
    "Grace Alele-Williams",
    [
      "grace alele williams",
      "grace alele"
    ],
    [
      "She was a mathematician.",
      "She led the University of Benin."
    ]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "What was the name of the 1929 women’s protest against colonial taxation and warrant chiefs in southeastern Nigeria?",
    "Aba Women’s Riot",
    [
      "aba women riot",
      "women war"
    ],
    [
      "It began around Oloko.",
      "It is also called the Women’s War."
    ]
  ],
  [
    "extreme",
    "landmark",
    "nigeria",
    "Which Nigerian national park is known for Chappal Waddi, the country’s highest mountain?",
    "Gashaka-Gumti National Park",
    [
      "gashaka gumti"
    ],
    [
      "It spans Taraba and Adamawa States.",
      "Its name is hyphenated."
    ]
  ],
  [
    "extreme",
    "artist",
    "nigeria",
    "Which Nigerian musician, known as the Evil Genius, released the album Expensive Shit?",
    "Fela Kuti",
    [
      "fela anikulapo kuti",
      "fela"
    ],
    [
      "He pioneered Afrobeat.",
      "He founded the Kalakuta Republic."
    ]
  ],
  [
    "extreme",
    "country",
    "international",
    "Which African country was formerly called Dahomey?",
    "Benin",
    [
      "republic of benin"
    ],
    [
      "It changed its official name in 1975.",
      "It borders Nigeria to the west."
    ]
  ],
  [
    "extreme",
    "landmark",
    "international",
    "Which Cambodian temple complex appears on the country’s national flag?",
    "Angkor Wat",
    [
      "angkor"
    ],
    [
      "It is near Siem Reap.",
      "It is a vast temple complex."
    ]
  ]
,
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian street snack is made from roasted corn?",
    "Roasted corn",
    [
      "roasted maize"
    ],
    [
      "It is commonly sold by roadside vendors.",
      "It is roasted over heat."
    ]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "Which popular Nigerian dish combines beans and corn?",
    "Adalu",
    [
      "beans and corn"
    ],
    [
      "It is a Yoruba dish.",
      "It combines two common staple crops."
    ]
  ],
  [
    "easy",
    "sport",
    "nigeria",
    "Which Nigerian women’s basketball team is nicknamed D’Tigress?",
    "Nigeria women’s national basketball team",
    [
      "dtigress",
      "d tigress",
      "nigeria women basketball"
    ],
    [
      "They represent Nigeria internationally.",
      "Their nickname begins with D."
    ]
  ],
  [
    "normal",
    "city",
    "nigeria",
    "Which city is the capital of Anambra State?",
    "Awka",
    [
      "awka city"
    ],
    [
      "It is in southeastern Nigeria.",
      "It is the state capital."
    ]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "Which Nigerian state is called the Gateway State?",
    "Ogun State",
    [
      "ogun"
    ],
    [
      "It shares a border with Lagos State.",
      "Its capital is Abeokuta."
    ]
  ],
  [
    "normal",
    "food",
    "nigeria",
    "What is the name of the Nigerian steamed bean pudding wrapped in leaves or containers?",
    "Moi moi",
    [
      "moi-moi",
      "moin moin",
      "moinmoin"
    ],
    [
      "It is made from blended beans.",
      "It is often eaten with jollof rice."
    ]
  ],
  [
    "normal",
    "landmark",
    "nigeria",
    "Which famous waterfall is located in Erin-Ijesha, Osun State?",
    "Olumirin Waterfalls",
    [
      "erin ijesha waterfalls",
      "olumirin falls"
    ],
    [
      "It is also called Erin-Ijesha Waterfalls.",
      "It is in Osun State."
    ]
  ],
  [
    "normal",
    "personality",
    "nigeria",
    "Which Nigerian author wrote The Famished Road?",
    "Ben Okri",
    [
      "benjamin okri"
    ],
    [
      "He won the Booker Prize for the novel.",
      "His surname is Okri."
    ]
  ],
  [
    "hard",
    "state",
    "nigeria",
    "Which Nigerian state has Damaturu as its capital?",
    "Yobe State",
    [
      "yobe"
    ],
    [
      "It is in northeastern Nigeria.",
      "Its capital begins with D."
    ]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which Nigerian monarch was exiled by the British in 1897 after the Benin Expedition?",
    "Oba Ovonramwen",
    [
      "ovonramwen nogbaisi",
      "oba ovonramwen"
    ],
    [
      "He ruled the Benin Kingdom.",
      "His exile followed the British punitive expedition."
    ]
  ],
  [
    "hard",
    "artist",
    "nigeria",
    "Which Nigerian musician is widely credited with popularising the Sakara style and is known as the “Baba Legba”?",
    "S. F. Olowookere",
    [
      "s f olowookere"
    ],
    [
      "He was an early Yoruba musician.",
      "This is a historical music question."
    ]
  ],
  [
    "hard",
    "landmark",
    "nigeria",
    "Which plateau in northern Nigeria is famous for its tin-mining history and distinctive rock formations?",
    "Jos Plateau",
    [
      "plateau jos"
    ],
    [
      "It is in Plateau State.",
      "Its name is shared with a major city."
    ]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian poet wrote the poem “The Anvil and the Hammer”?",
    "Kofi Awoonor",
    [
      "awoonor"
    ],
    [
      "He was a Ghanaian poet, not Nigerian.",
      "The question is a trick: the answer is Ghanaian poet Kofi Awoonor."
    ]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which 1946 constitutional arrangement divided Nigeria into three regions?",
    "Richards Constitution",
    [
      "1946 richards constitution"
    ],
    [
      "It was named after Governor Arthur Richards.",
      "It strengthened regionalism in colonial Nigeria."
    ]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian scholar and diplomat served as the first Nigerian vice-chancellor of the University of Ibadan?",
    "Kenneth Dike",
    [
      "kenneth Onwuka dike",
      "k o dike"
    ],
    [
      "He was a pioneering historian.",
      "He later became vice-chancellor at Ibadan."
    ]
  ],
  [
    "extreme",
    "landmark",
    "nigeria",
    "Which ancient settlement in Niger State is known for the remarkable terracotta figures associated with an early West African culture?",
    "Nok",
    [
      "nok culture",
      "nok settlement"
    ],
    [
      "The culture is named after a village in Kaduna State.",
      "Its terracotta sculptures are internationally known."
    ]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which Nigerian nationalist was known as the “Lion of Lisabi” and was a prominent Egba leader?",
    "Funmilayo Ransome-Kuti",
    [
      "funmilayo kuti"
    ],
    [
      "She was a women’s rights activist.",
      "The question's nickname is sometimes associated with her activism; verify attribution before production."
    ]
  ],
  [
    "extreme",
    "language",
    "nigeria",
    "Which language family includes Yoruba, Igbo and many other languages spoken across West Africa?",
    "Niger-Congo",
    [
      "niger congo",
      "niger congo language family"
    ],
    [
      "It is one of the world’s largest language families.",
      "It includes many languages south of the Sahara."
    ]
  ],
  [
    "extreme",
    "country",
    "international",
    "Which country’s former name was Upper Volta?",
    "Burkina Faso",
    [
      "upper volta"
    ],
    [
      "It was renamed in 1984.",
      "Its capital is Ouagadougou."
    ]
  ],
  [
    "extreme",
    "personality",
    "international",
    "Which Polish scientist won Nobel Prizes in both Physics and Chemistry?",
    "Marie Curie",
    [
      "marie sklodowska curie",
      "madame curie"
    ],
    [
      "She pioneered research on radioactivity.",
      "She was born in Warsaw."
    ]
  ]
];\n\nexport const GUESS_QUESTIONS = Object.freeze(rows.map(([difficulty, category, region, prompt, answer, acceptedAnswers, hints], index) => Object.freeze({
  id: 'GSS-' + String(index + 1).padStart(4, '0'),
  difficulty, category, region, prompt, answer, acceptedAnswers, hints,
  verified: true
})));

export const GUESS_DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard', 'extreme']);
export default GUESS_QUESTIONS;
