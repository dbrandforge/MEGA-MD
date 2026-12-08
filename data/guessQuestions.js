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
    "personality",
    "nigeria",
    "Which Nigerian politician became the country’s first President when Nigeria became a republic in 1963?",
    "Nnamdi Azikiwe",
    [
      "azikiwe"
    ],
    [
      "He was a leading nationalist and journalist.",
      "He became president in 1963."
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
    "Which Nigerian novelist wrote The Palm-Wine Drinkard?",
    "Amos Tutuola",
    [
      "amos tutuola"
    ],
    [
      "The novel was published in 1952.",
      "He was a Nigerian writer from Abeokuta."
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
    "Which archaeological culture of central Nigeria is famous for its remarkable terracotta sculptures?",
    "Nok culture",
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
    "Which Nigerian activist led the Abeokuta Women’s Union and campaigned against colonial taxation?",
    "Funmilayo Ransome-Kuti",
    [
      "funmilayo kuti"
    ],
    [
      "She was a women’s rights activist.",
      "She helped lead the 1940s Abeokuta women’s protests."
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
,
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Abia State?",
    "Umuahia",
    ["umuahia city"],
    ["It is in southeastern Nigeria.","It is the seat of Abia State government."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Adamawa State?",
    "Yola",
    ["yola city"],
    ["It is in northeastern Nigeria.","It is on the Benue River basin."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Akwa Ibom State?",
    "Uyo",
    ["uyo city"],
    ["It is in the South-South region.","It is known for its stadium and urban development."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Anambra State?",
    "Awka",
    ["awka city"],
    ["It is in southeastern Nigeria.","It is also known for metalworking traditions."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Bauchi State?",
    "Bauchi",
    ["bauchi city"],
    ["The city shares its name with the state.","It is in northeastern Nigeria."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Bayelsa State?",
    "Yenagoa",
    ["yenagoa city"],
    ["It is in the Niger Delta.","It became a state capital when Bayelsa was created in 1996."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Benue State?",
    "Makurdi",
    ["makurdi city"],
    ["It lies along the Benue River.","It is a major agricultural centre."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Borno State?",
    "Maiduguri",
    ["maiduguri city"],
    ["It is in northeastern Nigeria.","It is also known as the Borno State capital city."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Cross River State?",
    "Calabar",
    ["calabar city"],
    ["It is a historic coastal city.","It hosts the annual Calabar Carnival."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Delta State?",
    "Asaba",
    ["asaba city"],
    ["It is on the western bank of the Niger River.","It became the state capital after Delta State was created."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Ebonyi State?",
    "Abakaliki",
    ["abakaliki city"],
    ["It is in southeastern Nigeria.","The area is known for rice production."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Edo State?",
    "Benin City",
    ["benin"],
    ["It is the historic centre of the Benin Kingdom.","It is in southern Nigeria."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Ekiti State?",
    "Ado-Ekiti",
    ["ado ekiti","ado"],
    ["It is in southwestern Nigeria.","The city gives the state capital its name."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Enugu State?",
    "Enugu",
    ["enugu city"],
    ["It is associated with Nigeria’s coal-mining history.","It is in the southeast."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Gombe State?",
    "Gombe",
    ["gombe city"],
    ["The city shares its name with the state.","It is in northeastern Nigeria."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Imo State?",
    "Owerri",
    ["owerri city"],
    ["It is in southeastern Nigeria.","It is known for its hospitality and food culture."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Jigawa State?",
    "Dutse",
    ["dutse city"],
    ["It is in northern Nigeria.","It became the capital when Jigawa State was created in 1991."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Kaduna State?",
    "Kaduna",
    ["kaduna city"],
    ["It is an important northern Nigerian centre.","The city shares its name with the state."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Kano State?",
    "Kano",
    ["kano city"],
    ["It is a historic commercial centre.","It is one of northern Nigeria’s largest cities."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Katsina State?",
    "Katsina",
    ["katsina city"],
    ["The city shares its name with the state.","It is known for its historic emirate."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Kebbi State?",
    "Birnin Kebbi",
    ["birnin kebbi city"],
    ["It is in northwestern Nigeria.","It is the seat of the Kebbi State government."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Kogi State?",
    "Lokoja",
    ["lokoja city"],
    ["It is near the confluence of the Niger and Benue rivers.","It has an important place in Nigerian colonial history."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Kwara State?",
    "Ilorin",
    ["ilorin city"],
    ["It is a major city in north-central Nigeria.","It is the centre of the Ilorin Emirate."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Lagos State?",
    "Ikeja",
    ["ikeja city"],
    ["It is in the Lagos metropolitan area.","The state government is headquartered there."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Nasarawa State?",
    "Lafia",
    ["lafia city"],
    ["It is in north-central Nigeria.","It is the seat of the state government."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Niger State?",
    "Minna",
    ["minna city"],
    ["It is in north-central Nigeria.","It is a major railway town."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Ogun State?",
    "Abeokuta",
    ["abeokuta city"],
    ["Its name is often translated as 'under the rock'.","Olumo Rock is a major landmark there."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Ondo State?",
    "Akure",
    ["akure city"],
    ["It is in southwestern Nigeria.","It is the seat of the Ondo State government."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Osun State?",
    "Osogbo",
    ["osogbo city"],
    ["It is associated with the Osun-Osogbo Sacred Grove.","It is in southwestern Nigeria."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Oyo State?",
    "Ibadan",
    ["ibadan city"],
    ["It is one of West Africa’s largest historic cities.","The University of Ibadan is located there."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Plateau State?",
    "Jos",
    ["jos city"],
    ["It is known for its cooler climate and plateau setting.","It has a history linked to tin mining."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Rivers State?",
    "Port Harcourt",
    ["portharcourt","port harcourt city"],
    ["It is a major Niger Delta port city.","It is an important centre for Nigeria’s oil industry."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Sokoto State?",
    "Sokoto",
    ["sokoto city"],
    ["It is a historic centre of the Sokoto Caliphate.","It is in northwestern Nigeria."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Taraba State?",
    "Jalingo",
    ["jalingo city"],
    ["It is in northeastern Nigeria.","It is the seat of the Taraba State government."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Yobe State?",
    "Damaturu",
    ["damaturu city"],
    ["It is in northeastern Nigeria.","It became the state capital when Yobe was created in 1991."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "What is the capital of Zamfara State?",
    "Gusau",
    ["gusau city"],
    ["It is in northwestern Nigeria.","It is the seat of the state government."]
  ]
,
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian swallow is commonly made from cassava flour?",
    "Garri",
    ["eba","cassava flakes"],
    ["It is often soaked in water or prepared as a swallow.","It is made from processed cassava."]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "What is the name of the spicy Nigerian grilled meat commonly sold by suya spots?",
    "Suya",
    ["tsire"],
    ["It is often coated with yaji spice.","It is commonly made with beef."]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian breakfast food is made from fermented maize and is often eaten with akara?",
    "Pap",
    ["ogi","akamu"],
    ["It is a smooth maize porridge.","It is often served with bean cakes."]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian soup is made with chopped okra and often has a thick, slippery texture?",
    "Okra soup",
    ["okra"],
    ["It is often eaten with a swallow.","Its key vegetable is green and seeded."]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian snack is made by frying ripe plantain slices?",
    "Dodo",
    ["fried plantain","plantain"],
    ["It is often served as a side dish.","The plantain is sliced before frying."]
  ],
  [
    "easy",
    "ingredient",
    "nigeria",
    "What is the Yoruba name commonly used for fermented locust beans?",
    "Iru",
    ["iru woro","iru pete"],
    ["It is used to season soups and stews.","It has a distinctive fermented aroma."]
  ],
  [
    "easy",
    "culture",
    "nigeria",
    "What is the name of the traditional Yoruba talking drum?",
    "Gangan",
    ["dundun"],
    ["It can imitate the tones of speech.","It is played with a curved stick."]
  ],
  [
    "easy",
    "culture",
    "nigeria",
    "Which Nigerian festival is famous for a large annual street carnival in Calabar?",
    "Calabar Carnival",
    ["carnival calabar"],
    ["It takes place in Cross River State.","It is often called Africa’s biggest street party."]
  ],
  [
    "easy",
    "landmark",
    "nigeria",
    "Which large rock formation is a major tourist attraction in Abeokuta?",
    "Olumo Rock",
    ["olumo"],
    ["It is in Ogun State.","Its name is associated with refuge and shelter."]
  ],
  [
    "easy",
    "landmark",
    "nigeria",
    "Which Nigerian landmark in Abuja is a prominent granite monolith shaped like a large rounded rock?",
    "Aso Rock",
    ["aso"],
    ["It overlooks Nigeria’s capital city.","Several government buildings are nearby."]
  ],
  [
    "easy",
    "sport",
    "nigeria",
    "What is the nickname of Nigeria’s men’s national football team?",
    "Super Eagles",
    ["the super eagles"],
    ["They wear Nigeria’s national colours.","They are governed by the Nigeria Football Federation."]
  ],
  [
    "easy",
    "sport",
    "nigeria",
    "What is the nickname of Nigeria’s women’s national football team?",
    "Super Falcons",
    ["the super falcons"],
    ["They have won multiple continental titles.","They represent Nigeria in women’s international football."]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian singer is known for the song African Queen?",
    "2Baba",
    ["2face","2face idibia","innocent idibia"],
    ["His birth name is Innocent Idibia.","The song became a major hit in the 2000s."]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian singer released the song Johnny?",
    "Yemi Alade",
    ["yemi"],
    ["She is known for energetic Afropop performances.","The song became popular across Africa."]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian rapper is popularly known as Olamide Baddo?",
    "Olamide",
    ["olamide adedeji","baddo"],
    ["He is associated with YBNL Nation.","He is known for Yoruba and English rap."]
  ],
  [
    "easy",
    "city",
    "nigeria",
    "Which Nigerian city is famous for its annual Durbar festival and historic emirate?",
    "Kano",
    ["kano city"],
    ["It is in northern Nigeria.","The festival features horsemen and royal processions."]
  ],
  [
    "easy",
    "country",
    "nigeria",
    "What is the official currency of Nigeria?",
    "Naira",
    ["naira currency","ngn"],
    ["Its symbol is ₦.","It is divided into 100 kobo."]
  ],
  [
    "easy",
    "geography",
    "nigeria",
    "Which major river gives its name to Nigeria?",
    "Niger River",
    ["river niger","the niger"],
    ["It flows through West Africa.","It meets the Benue at Lokoja."]
  ],
  [
    "easy",
    "geography",
    "nigeria",
    "Which river joins the Niger at Lokoja?",
    "Benue River",
    ["river benue","the benue"],
    ["It flows westward across central Nigeria.","Its confluence is a major Nigerian geographic landmark."]
  ],
  [
    "easy",
    "language",
    "nigeria",
    "Which three languages are commonly described as Nigeria’s major indigenous languages?",
    "Hausa, Igbo and Yoruba",
    ["hausa igbo yoruba","yoruba igbo hausa"],
    ["They are spoken across different regions of the country.","English is Nigeria’s official language."]
  ],
  [
    "normal",
    "landmark",
    "nigeria",
    "Which historic wall and moat system once surrounded the old city of Benin?",
    "Benin Moat",
    ["iya","benin city walls"],
    ["It is associated with the ancient Benin Kingdom.","It is an extensive earthwork system."]
  ],
  [
    "normal",
    "landmark",
    "nigeria",
    "Which Nigerian UNESCO World Heritage Site is located in Adamawa State and is known for its traditional architecture and monoliths?",
    "Sukur Cultural Landscape",
    ["sukur"],
    ["It is a cultural landscape in northeastern Nigeria.","Its traditional settlement layout and stone structures are part of its heritage."]
  ],
  [
    "normal",
    "history",
    "nigeria",
    "Which Nigerian city served as the capital of the Sokoto Caliphate?",
    "Sokoto",
    ["sokoto city"],
    ["The caliphate was established in the early nineteenth century.","Usman dan Fodio was its founding leader."]
  ],
  [
    "normal",
    "personality",
    "nigeria",
    "Who founded the Sokoto Caliphate in the early nineteenth century?",
    "Usman dan Fodio",
    ["shehu usman dan fodio","uthman dan fodio"],
    ["He was a Fulani Islamic scholar and reformer.","The caliphate became a major West African state."]
  ],
  [
    "normal",
    "literature",
    "nigeria",
    "Which Nigerian author wrote the novel Purple Hibiscus?",
    "Chimamanda Ngozi Adichie",
    ["chimamanda adichie"],
    ["It was her debut novel.","It explores family, religion and political change."]
  ],
  [
    "normal",
    "literature",
    "nigeria",
    "Which Nigerian playwright wrote The Lion and the Jewel?",
    "Wole Soyinka",
    ["wole"],
    ["He won the Nobel Prize in Literature.","The play is set in a Yoruba village."]
  ],
  [
    "normal",
    "history",
    "nigeria",
    "In what year did Nigeria gain independence from Britain?",
    "1960",
    ["1 october 1960","october 1960"],
    ["Independence Day is marked on 1 October.","Nigeria became a republic three years later."]
  ],
  [
    "normal",
    "history",
    "nigeria",
    "On what date does Nigeria celebrate Independence Day?",
    "1 October",
    ["october 1","first of october"],
    ["It commemorates independence in 1960.","It is a national public holiday."]
  ],
  [
    "normal",
    "geography",
    "nigeria",
    "Which Nigerian state contains the confluence of the Niger and Benue rivers?",
    "Kogi State",
    ["kogi"],
    ["The meeting point is near Lokoja.","Lokoja is the state capital."]
  ],
  [
    "normal",
    "geography",
    "nigeria",
    "Which Nigerian mountain is widely identified as the country’s highest peak?",
    "Chappal Waddi",
    ["gangirwal"],
    ["It is in the Mambilla Plateau area.","It lies within Taraba State."]
  ],
  [
    "normal",
    "culture",
    "nigeria",
    "Which Nigerian cultural group is especially associated with the elaborate Ekpe masquerade society?",
    "Efik",
    ["efik people"],
    ["The tradition is prominent in Cross River and Akwa Ibom.","Ekpe is also associated with Ibibio and related communities."]
  ],
  [
    "normal",
    "culture",
    "nigeria",
    "Which Nigerian city is known for the annual Osun-Osogbo festival?",
    "Osogbo",
    ["osun osogbo"],
    ["The festival honours the river goddess Osun.","It is held in Osun State."]
  ],
  [
    "normal",
    "artist",
    "nigeria",
    "Which Nigerian musician is known for pioneering the Fuji music genre?",
    "Ayinde Barrister",
    ["sikiru ayinde barrister","sikiru ayinde"],
    ["He was a major figure in the development of Fuji.","He was widely known as the father of Fuji music."]
  ],
  [
    "normal",
    "artist",
    "nigeria",
    "Which Nigerian highlife musician was popularly known as the Oriental Brothers’ frontman and released many Igbo highlife recordings?",
    "Dr Sir Warrior",
    ["sir warrior","christogonus ezebuiro obinna"],
    ["He was associated with Oriental Brothers International Band.","He was a major Igbo highlife musician."]
  ],
  [
    "normal",
    "sport",
    "nigeria",
    "Which Nigerian athlete won the women’s long jump gold medal at the 1996 Atlanta Olympics?",
    "Chioma Ajunwa",
    ["chioma"],
    ["She became Nigeria’s first individual Olympic gold medallist.","She competed in athletics."]
  ],
  [
    "normal",
    "sport",
    "nigeria",
    "Which Nigerian footballer was a key member of the team that won Olympic football gold in 1996?",
    "Nwankwo Kanu",
    ["kanu"],
    ["He was nicknamed Papilo.","He later played for Arsenal."]
  ],
  [
    "normal",
    "state",
    "nigeria",
    "Which Nigerian state is home to the Mambilla Plateau?",
    "Taraba State",
    ["taraba"],
    ["It is in southeastern Taraba State.","It is known for high elevations and cool climate."]
  ],
  [
    "normal",
    "landmark",
    "nigeria",
    "Which historic Nigerian city is home to the ancient Kano City Walls?",
    "Kano",
    ["kano city"],
    ["The walls once enclosed the old city.","They are a major part of Kano’s heritage."]
  ],
  [
    "normal",
    "food",
    "nigeria",
    "Which northern Nigerian swallow is commonly made from rice or maize and served with soup?",
    "Tuwo",
    ["tuwo shinkafa","tuwo masara"],
    ["It is commonly eaten in northern Nigeria.","Different versions use rice, maize or millet."]
  ],
  [
    "normal",
    "food",
    "nigeria",
    "What is the name of the Nigerian rice dish cooked with palm oil and often associated with the Niger Delta?",
    "Native rice",
    ["palm oil rice","concoction rice"],
    ["It may include assorted fish and seafood.","It is distinct from tomato-based party jollof."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which 1954 constitutional reform introduced a federal structure with regional self-government in Nigeria?",
    "Lyttleton Constitution",
    ["1954 lyttleton constitution"],
    ["It followed the 1953 constitutional crisis.","It formalised Nigeria’s federal system."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Who was Nigeria’s first indigenous Governor-General after independence?",
    "Nnamdi Azikiwe",
    ["dr nnamdi azikiwe","azikiwe"],
    ["He later became the first President of the republic.","He succeeded the British representative at independence."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Who was Nigeria’s first Prime Minister?",
    "Abubakar Tafawa Balewa",
    ["tafawa balewa","sir abubakar tafawa balewa"],
    ["He served from independence until 1966.","He was a prominent northern Nigerian politician."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which Nigerian head of state announced the creation of 12 states in 1967?",
    "Yakubu Gowon",
    ["general yakubu gowon","gowon"],
    ["The restructuring took place during the Nigerian Civil War.","He was head of state from 1966 to 1975."]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian historian wrote Trade and Politics in the Niger Delta?",
    "Kenneth Dike",
    ["kenneth Onwuka dike"],
    ["He was a pioneer of modern Nigerian historiography.","He served as University of Ibadan vice-chancellor."]
  ],
  [
    "hard",
    "literature",
    "nigeria",
    "Which Nigerian poet wrote the collection A Shuttle in the Crypt?",
    "Wole Soyinka",
    ["soyinka"],
    ["He was imprisoned during the Nigerian Civil War period.","He won the 1986 Nobel Prize in Literature."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which 1960s Nigerian political crisis involved the disputed 1965 Western Region election?",
    "Western Region crisis",
    ["western region election crisis","1965 western region crisis"],
    ["It contributed to political instability before the 1966 coup.","It is also associated with the term 'Operation Wetie'."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "What was the name of the secessionist state declared in southeastern Nigeria in 1967?",
    "Republic of Biafra",
    ["biafra"],
    ["The declaration preceded the Nigerian Civil War.","It was led by Chukwuemeka Odumegwu Ojukwu."]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Who led the secessionist Republic of Biafra during the Nigerian Civil War?",
    "Chukwuemeka Odumegwu Ojukwu",
    ["emeka ojukwu","odumegwu ojukwu","ojukwu"],
    ["He was a military officer and politician.","He declared Biafra’s independence in 1967."]
  ],
  [
    "hard",
    "landmark",
    "nigeria",
    "Which ancient settlement in northern Nigeria is associated with the Nok culture’s terracotta discoveries?",
    "Nok",
    ["nok village"],
    ["It is in present-day Kaduna State.","The culture is known for early terracotta sculpture."]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian writer wrote the novel The Concubine?",
    "Elechi Amadi",
    ["elechi"],
    ["The novel was published in 1966.","He was from the Ikwerre area of Rivers State."]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian novelist wrote The Man Died, a prison memoir?",
    "Wole Soyinka",
    ["soyinka"],
    ["The book recounts his imprisonment during the civil war.","He is also a playwright and poet."]
  ],
  [
    "hard",
    "culture",
    "nigeria",
    "Which Yoruba festival features the appearance of the Egungun masquerades?",
    "Egungun festival",
    ["egungun"],
    ["It honours ancestral spirits.","It is observed in Yoruba communities."]
  ],
  [
    "hard",
    "culture",
    "nigeria",
    "What is the name of the traditional Igbo title-taking system associated with the Ozo institution?",
    "Ozo",
    ["ozo title"],
    ["It is a prestigious traditional institution.","Its customs vary among Igbo communities."]
  ],
  [
    "hard",
    "geography",
    "nigeria",
    "Which Nigerian lake was created by the damming of the River Niger near New Bussa?",
    "Kainji Lake",
    ["lake kainji"],
    ["It is associated with Kainji Dam.","It is in Niger State."]
  ],
  [
    "hard",
    "landmark",
    "nigeria",
    "Which Nigerian national park includes the historic Okomu Forest Reserve?",
    "Okomu National Park",
    ["okomu"],
    ["It is in Edo State.","It protects lowland rainforest habitat."]
  ],
  [
    "hard",
    "city",
    "nigeria",
    "Which Nigerian city is home to the National Theatre, a major performing-arts landmark?",
    "Lagos",
    ["lagos city"],
    ["The theatre is in Iganmu.","The city is Nigeria’s largest commercial centre."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which Nigerian nationalist founded the Nigerian Youth Movement in 1934 alongside other Lagos intellectuals?",
    "Ernest Ikoli",
    ["ernest ikoli"],
    ["He was a journalist and political activist.","The movement became an influential nationalist organisation."]
  ],
  [
    "hard",
    "artist",
    "nigeria",
    "Which Nigerian musician pioneered Afrobeat and founded the Kalakuta Republic?",
    "Fela Kuti",
    ["fela"],
    ["He named the genre Afrobeat.","The album title also matches a Chinua Achebe novel."]
  ],
  [
    "hard",
    "food",
    "nigeria",
    "Which traditional Tiv dish is made from pounded cocoyam leaves and is often called pounded yam of the Tiv?",
    "Alekya",
    ["alegya"],
    ["It is associated with Benue State.","It is a traditional Tiv food."]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian woman was a prominent anti-colonial activist and founder of the Nigerian Women’s Union?",
    "Funmilayo Ransome-Kuti",
    ["funmilayo ransome kuti"],
    ["She campaigned for women’s rights and political representation.","She was also active in Abeokuta."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which 1922 constitutional reform introduced elected representation into the Legislative Council in Lagos and Calabar?",
    "Clifford Constitution",
    ["1922 clifford constitution"],
    ["It was named after Governor Hugh Clifford.","It introduced a limited franchise."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which nationalist organisation was founded in 1923 by Herbert Macaulay and others?",
    "Nigerian National Democratic Party",
    ["nndp"],
    ["It contested elections under the Clifford Constitution.","It was one of Nigeria’s earliest political parties."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Who is widely regarded as the founder of modern Nigerian nationalism and founded the Nigerian National Democratic Party?",
    "Herbert Macaulay",
    ["omooba herbert macaulay"],
    ["He was an engineer and political activist.","He helped establish the NNDP in 1923."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which 1950 constitutional conference led to the Macpherson Constitution?",
    "Ibadan Constitutional Conference",
    ["1950 ibadan conference","ibadan conference"],
    ["It involved consultations across Nigeria.","The constitution came into effect in 1951."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which Nigerian constitutional framework came into force in 1951 and replaced the Richards Constitution?",
    "Macpherson Constitution",
    ["1951 macpherson constitution"],
    ["It was named after Governor John Macpherson.","It followed extensive consultations."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian jurist chaired the 1976 Constitution Drafting Committee?",
    "Chief Rotimi Williams",
    ["rotimi williams","frederick rotimi alade williams"],
    ["He was a leading constitutional lawyer.","The committee prepared proposals for the 1979 constitution."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which Nigerian republic began on 1 October 1963?",
    "First Nigerian Republic",
    ["first republic","first republic of nigeria"],
    ["Nigeria adopted a republican constitution in 1963.","Nnamdi Azikiwe became its first president."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which military ruler transferred power to civilian government on 1 October 1979?",
    "Olusegun Obasanjo",
    ["obasanjo"],
    ["He handed power to the Second Republic.","He was a military head of state before becoming an elected president later."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian leader was elected president in 1979 under the Second Republic?",
    "Shehu Shagari",
    ["alhaji shehu shagari"],
    ["He was the first executive president of Nigeria.","His government ended in the 1983 military coup."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which military coup brought Muhammadu Buhari to power in December 1983?",
    "1983 Nigerian coup d’état",
    ["1983 coup","december 1983 coup"],
    ["It overthrew the Second Republic.","Buhari became head of state."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian diplomat served as the first African Secretary-General of the Commonwealth?",
    "Emeka Anyaoku",
    ["chief emeka anyaoku"],
    ["He held the office from 1990 to 2000.","He is from Obosi in Anambra State."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian author wrote the novel The Interpreters?",
    "Wole Soyinka",
    ["soyinka"],
    ["It was published in 1965.","It is an important work of modern African literature."]
  ],
  [
    "extreme",
    "literature",
    "nigeria",
    "Which Nigerian poet wrote the collection The Poet Lied?",
    "Niyi Osundare",
    ["osundare"],
    ["He is known for socially engaged poetry.","He is also an academic and literary critic."]
  ],
  [
    "extreme",
    "culture",
    "nigeria",
    "Which Nigerian art tradition is associated with the carved wooden doors and palace panels of the Yoruba kingdom of Owo?",
    "Owo woodcarving",
    ["owo carving"],
    ["Owo is in Ondo State.","The tradition is known for intricate relief carving."]
  ],
  [
    "extreme",
    "geography",
    "nigeria",
    "Which Nigerian river is the principal tributary that joins the Niger at Lokoja?",
    "Benue River",
    ["benue"],
    ["It rises in the Adamawa Plateau region of Cameroon.","Its confluence with the Niger is at Lokoja."]
  ],
  [
    "extreme",
    "landmark",
    "nigeria",
    "Which Nigerian UNESCO World Heritage Site in Adamawa State is a traditional settlement known for its architecture and cultural landscape?",
    "Sukur Cultural Landscape",
    ["sukur"],
    ["It is in the Mandara Mountains area.","It was inscribed on the UNESCO World Heritage List in 1999."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which pre-colonial Yoruba city-state was a major centre of the Oyo Empire?",
    "Oyo-Ile",
    ["old oyo","oyo ile"],
    ["It was the historic capital of the Oyo Empire.","Its ruins are within Old Oyo National Park."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian historian wrote A History of the Yoruba?",
    "Samuel Johnson",
    ["rev samuel johnson"],
    ["The book was published posthumously in 1921.","He was an Anglican clergyman of Yoruba origin."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which pre-colonial kingdom was ruled from the city of Kano and became a major centre of trans-Saharan trade?",
    "Kano Emirate",
    ["emirate of kano"],
    ["It developed within the Hausa city-state tradition.","Its historic commercial networks linked North Africa and West Africa."]
  ],
  [
    "extreme",
    "culture",
    "nigeria",
    "Which ceremonial parade features elaborately dressed horsemen in northern Nigerian emirates?",
    "Durbar", 
    ["durbar horsemen","durbar"],
    ["It features elaborately dressed horsemen.","It is held during major Islamic celebrations in some emirates."]
  ],
  [
    "extreme",
    "artist",
    "nigeria",
    "Which Nigerian musician and bandleader popularised the highlife song Sweet Mother?",
    "Prince Nico Mbarga",
    ["nico mbarga","prince nico"],
    ["The song was released in 1976.","He was known for blending highlife and Congolese rumba influences."]
  ]
,
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian dish is made by boiling yam and pounding it into a smooth dough?",
    "Pounded yam",
    ["iyan"],
    ["It is commonly served with egusi or vegetable soup.","It is a popular swallow in many parts of Nigeria."]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian snack is made from grated cassava that is fermented, dried and often eaten with groundnuts?",
    "Garri",
    ["cassava flakes"],
    ["It can be soaked in cold water.","It is made from cassava."]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "What is the name of the spicy Nigerian pepper soup commonly made with fish, goat meat or chicken?",
    "Pepper soup",
    ["nigerian pepper soup"],
    ["It is a hot, brothy dish.","It is often flavoured with local spices."]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "Which Nigerian dish is made from beans cooked into a soft, seasoned pudding?",
    "Ewa agoyin",
    ["ewa aganyin"],
    ["It is commonly served with a pepper sauce.","It is associated with Lagos street food."]
  ],
  [
    "easy",
    "food",
    "nigeria",
    "What is the name of the popular Nigerian snack made from cassava dough and often eaten with soup?",
    "Fufu",
    ["akpu","loi loi"],
    ["It is fermented before cooking in many preparations.","It is a swallow food."]
  ],
  [
    "easy",
    "ingredient",
    "nigeria",
    "Which leafy vegetable is commonly called ugu in Nigerian markets?",
    "Fluted pumpkin leaves",
    ["ugu","pumpkin leaves"],
    ["It is used in soups and vegetable dishes.","It is especially common in southeastern and southern Nigerian cooking."]
  ],
  [
    "easy",
    "ingredient",
    "nigeria",
    "What is the common name for the large, starchy tuber used to make amala?",
    "Yam",
    ["white yam"],
    ["It is peeled, dried and processed into flour for some preparations.","It is a staple crop in West Africa."]
  ],
  [
    "easy",
    "city",
    "nigeria",
    "Which Nigerian city is known as the Garden City?",
    "Port Harcourt",
    ["portharcourt"],
    ["It is the capital of Rivers State.","It is a major city in the Niger Delta."]
  ],
  [
    "easy",
    "city",
    "nigeria",
    "Which Nigerian city is famous for the ancient Emir’s Palace and Gidan Makama Museum?",
    "Kano",
    ["kano city"],
    ["It is in northern Nigeria.","It is a historic Hausa commercial centre."]
  ],
  [
    "easy",
    "landmark",
    "nigeria",
    "Which famous Nigerian rock formation is located in Niger State and is sometimes called the Zuma Rock of the north?",
    "Zuma Rock",
    ["zuma"],
    ["It is near Abuja along the Kaduna road.","It is a prominent inselberg."]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian singer is known for the song Joromi?",
    "Sir Victor Uwaifo",
    ["victor uwaifo"],
    ["He was also a sculptor and professor.","He was a prominent highlife musician."]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian singer released the hit song Buga with Kizz Daniel?",
    "Tekno",
    ["augustine miles kelechi"],
    ["He is also a songwriter and producer.","His stage name has five letters."]
  ],
  [
    "easy",
    "artist",
    "nigeria",
    "Which Nigerian singer is popularly called the Koko Master?",
    "D'banj",
    ["dbanj","oladapo daniel oyebanjo"],
    ["He released the song Oliver Twist.","His stage name includes an apostrophe."]
  ],
  [
    "easy",
    "sport",
    "nigeria",
    "Which Nigerian football club is nicknamed the People's Elephant?",
    "Enyimba",
    ["enyimba fc","enyimba international"],
    ["The club is based in Aba.","It has won the CAF Champions League."]
  ],
  [
    "easy",
    "culture",
    "nigeria",
    "What is the name of the Yoruba traditional cap often worn with agbada?",
    "Fila",
    ["yoruba fila"],
    ["It is a soft or structured cap.","It is part of traditional Yoruba male attire."]
  ],
  [
    "easy",
    "geography",
    "nigeria",
    "Which Nigerian state is home to the Yankari Game Reserve?",
    "Bauchi State",
    ["bauchi"],
    ["The reserve is known for wildlife and warm springs.","It is in northeastern Nigeria."]
  ],
  [
    "easy",
    "country",
    "international",
    "Which country is home to the Great Wall?",
    "China",
    ["people's republic of china"],
    ["It is in East Asia.","The structure was built and expanded over centuries."]
  ],
  [
    "easy",
    "country",
    "international",
    "Which country has the cities of Rome, Milan and Naples?",
    "Italy",
    ["italian republic"],
    ["Its capital is Rome.","It is shaped like a boot on maps."]
  ],
  [
    "easy",
    "landmark",
    "international",
    "Which famous clock tower is part of the Palace of Westminster in London?",
    "Big Ben",
    ["elizabeth tower"],
    ["The name is commonly used for the tower’s great bell.","It stands beside the River Thames."]
  ],
  [
    "easy",
    "sport",
    "international",
    "Which sport is played at Wimbledon?",
    "Tennis",
    ["lawn tennis"],
    ["It is played with a racket and ball.","The tournament is held in London."]
  ],
  [
    "normal",
    "history",
    "nigeria",
    "Which Nigerian nationalist was popularly known as the Lion of Lisabi?",
    "Obafemi Awolowo",
    ["chief obafemi awolowo","awolowo"],
    ["He was a leading Yoruba politician.","He founded the Action Group."]
  ],
  [
    "normal",
    "history",
    "nigeria",
    "Which political party was founded by Obafemi Awolowo in 1951?",
    "Action Group",
    ["ag"],
    ["It was influential in the Western Region.","Its founder later became a prominent national statesman."]
  ],
  [
    "normal",
    "history",
    "nigeria",
    "Who was the first Premier of the Western Region of Nigeria?",
    "Obafemi Awolowo",
    ["awolowo"],
    ["He introduced free primary education in the region.","He was a major leader of the Action Group."]
  ],
  [
    "normal",
    "history",
    "nigeria",
    "Who was the first Premier of the Eastern Region of Nigeria?",
    "Nnamdi Azikiwe",
    ["azikiwe"],
    ["He was a leading nationalist and journalist.","He later became Nigeria’s first president."]
  ],
  [
    "normal",
    "history",
    "nigeria",
    "Who was the first Premier of the Northern Region of Nigeria?",
    "Ahmadu Bello",
    ["sardauna of sokoto","sir ahmadu bello"],
    ["He was known as the Sardauna of Sokoto.","He founded the Northern People’s Congress."]
  ],
  [
    "normal",
    "literature",
    "nigeria",
    "Which Nigerian author wrote the novel The Joys of Motherhood?",
    "Buchi Emecheta",
    ["florence onyebuchi emecheta"],
    ["The novel explores motherhood and women’s roles.","She was born in Lagos."]
  ],
  [
    "normal",
    "literature",
    "nigeria",
    "Which Nigerian author wrote the novel Season of Anomy?",
    "Wole Soyinka",
    ["soyinka"],
    ["He is a Nobel laureate.","The novel was published in 1973."]
  ],
  [
    "normal",
    "literature",
    "nigeria",
    "Which Nigerian writer wrote the novel Oil on Water?",
    "Helon Habila",
    ["helon"],
    ["The novel is set in the Niger Delta.","It explores oil conflict and environmental damage."]
  ],
  [
    "normal",
    "literature",
    "nigeria",
    "Which Nigerian author wrote the novel Stay with Me?",
    "Ayobami Adebayo",
    ["ayobami"],
    ["It is her debut novel.","The story is set in Nigeria."]
  ],
  [
    "normal",
    "personality",
    "nigeria",
    "Which Nigerian architect designed the National Mosque in Abuja?",
    "Farrukh Erkan",
    ["farrukh erkan"],
    ["The mosque is a major landmark in the Federal Capital Territory.","It was completed in the 1980s."]
  ],
  [
    "normal",
    "personality",
    "nigeria",
    "Which Nigerian agency is responsible for coordinating the country’s national space programme?",
    "National Space Research and Development Agency",
    ["nasrda"],
    ["Its abbreviation is NASRDA.","It was established in 1999."]
  ],
  [
    "normal",
    "geography",
    "nigeria",
    "Which Nigerian state contains the Obudu Mountain Resort?",
    "Cross River State",
    ["cross river"],
    ["The resort is in the Obanliku area.","It is known for its cool climate and mountain scenery."]
  ],
  [
    "normal",
    "geography",
    "nigeria",
    "Which Nigerian state contains the Ogbunike Caves?",
    "Anambra State",
    ["anambra"],
    ["The caves are near Ogbunike town.","They are a protected natural and cultural site."]
  ],
  [
    "normal",
    "geography",
    "nigeria",
    "Which Nigerian state is home to the Gurara Waterfalls?",
    "Niger State",
    ["niger"],
    ["The falls are near Suleja and Abuja.","They are a popular natural attraction."]
  ],
  [
    "normal",
    "geography",
    "nigeria",
    "Which Nigerian state is home to the Ikogosi Warm Springs?",
    "Ekiti State",
    ["ekiti"],
    ["Warm and cold springs meet at the site.","It is a well-known tourist attraction."]
  ],
  [
    "normal",
    "culture",
    "nigeria",
    "Which Nigerian people are especially associated with the annual Argungu Fishing Festival?",
    "Kebbi people",
    ["kebbi"],
    ["The festival is held in Kebbi State.","It features a large traditional fishing competition."]
  ],
  [
    "normal",
    "culture",
    "nigeria",
    "Which Nigerian masquerade tradition is associated with the Igbo community and often appears during festivals and funerals?",
    "Mmanwu",
    ["igbo masquerade"],
    ["It involves masked performers.","The tradition varies across Igbo communities."]
  ],
  [
    "normal",
    "culture",
    "nigeria",
    "Which traditional Yoruba fabric is commonly woven on a loom and worn for ceremonies?",
    "Aso oke",
    ["aso ofi","aso oke fabric"],
    ["It is a handwoven textile.","It is often used for weddings and important celebrations."]
  ],
  [
    "normal",
    "artist",
    "nigeria",
    "Which Nigerian singer released the album African Giant?",
    "Burna Boy",
    ["damini ogulu"],
    ["The album was nominated for a Grammy.","He is known as the African Giant."]
  ],
  [
    "normal",
    "artist",
    "nigeria",
    "Which Nigerian music producer is popularly known as Don Jazzy?",
    "Michael Collins Ajereh",
    ["don jazzy"],
    ["He co-founded Mo' Hits Records.","He founded Mavin Records."]
  ],
  [
    "normal",
    "artist",
    "nigeria",
    "Which Nigerian singer is known as the Kokomaster and was part of the Mo' Hits era?",
    "D'banj",
    ["dbanj"],
    ["He collaborated with Don Jazzy.","He released the hit Oliver Twist."]
  ],
  [
    "normal",
    "sport",
    "nigeria",
    "Which Nigerian athlete won the 1998 World Junior Championships 100 metres title and later became a world champion?",
    "Francis Obikwelu",
    ["obikwelu"],
    ["He later represented Portugal.","He was born in Nigeria."]
  ],
  [
    "normal",
    "sport",
    "nigeria",
    "Which Nigerian footballer is nicknamed the Jay-Jay?",
    "Austin Okocha",
    ["jay jay okocha","okocha"],
    ["He played for Bolton Wanderers and Paris Saint-Germain.","He was famous for his dribbling skills."]
  ],
  [
    "normal",
    "sport",
    "nigeria",
    "Which Nigerian footballer scored the winning goal in the 1994 Africa Cup of Nations final?",
    "Emmanuel Amunike",
    ["amunike"],
    ["Nigeria defeated Zambia in the final.","He later played for Barcelona."]
  ],
  [
    "normal",
    "food",
    "nigeria",
    "Which Nigerian soup is traditionally prepared with bitterleaf as a key ingredient?",
    "Ofe onugbu",
    ["onugbu soup","bitterleaf soup"],
    ["It is associated with Igbo cuisine.","The leaf is washed to reduce bitterness."]
  ],
  [
    "normal",
    "food",
    "nigeria",
    "Which Nigerian dish is made from fermented cassava dough and is often eaten with soup in the Niger Delta?",
    "Starch",
    ["usí"],
    ["It is commonly served with banga soup.","It is a stretchy swallow."]
  ],
  [
    "normal",
    "food",
    "nigeria",
    "What is the name of the Nigerian palm-fruit soup commonly eaten with starch or eba?",
    "Banga soup",
    ["ofe akwu"],
    ["It is made from palm fruit extract.","It is popular in the Niger Delta and southeastern Nigeria."]
  ],
  [
    "normal",
    "food",
    "nigeria",
    "Which Nigerian soup is made with ground peanuts or groundnuts?",
    "Groundnut soup",
    ["peanut soup"],
    ["It is prepared in several Nigerian regions.","Its thickener is a familiar legume."]
  ],
  [
    "normal",
    "car",
    "nigeria",
    "Which Japanese carmaker produces the Hilux pickup truck?",
    "Toyota",
    ["toyota"],
    ["The vehicle is popular for utility use.","It is a pickup model."]
  ],
  [
    "normal",
    "car",
    "international",
    "Which Swedish carmaker is associated with the XC90 and the S60?",
    "Volvo",
    ["volvo cars"],
    ["The brand is known for safety engineering.","Its headquarters are in Gothenburg."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which 1946 constitution divided Nigeria into three regions for administrative purposes?",
    "Richards Constitution",
    ["1946 richards constitution"],
    ["It was named after Governor Arthur Richards.","It introduced regional councils."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which Nigerian nationalist founded the newspaper West African Pilot?",
    "Nnamdi Azikiwe",
    ["azikiwe"],
    ["The newspaper began publication in 1937.","It became influential in nationalist politics."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which organisation did Herbert Macaulay and Nnamdi Azikiwe help establish in 1944?",
    "National Council of Nigeria and the Cameroons",
    ["ncnc","national council of nigeria and the cameroons"],
    ["It became a major nationalist party.","Its initials were NCNC."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which Nigerian political leader was popularly known as the Sardauna of Sokoto?",
    "Ahmadu Bello",
    ["sardauna"],
    ["He was the Premier of Northern Nigeria.","He founded the Northern People's Congress."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which Nigerian leader was head of state during the transition to the Second Republic in 1979?",
    "Olusegun Obasanjo",
    ["obasanjo"],
    ["He handed power to an elected civilian government.","He later served as a civilian president."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which Nigerian military ruler introduced the Structural Adjustment Programme in 1986?",
    "Ibrahim Babangida",
    ["ibrahim badamasi babangida","ibb"],
    ["He was head of state from 1985 to 1993.","The policy was known as SAP."]
  ],
  [
    "hard",
    "history",
    "nigeria",
    "Which Nigerian head of state annulled the 12 June 1993 presidential election?",
    "Ibrahim Babangida",
    ["babaginda","ibb"],
    ["The election is widely regarded as one of Nigeria’s freest.","The leading candidate was Moshood Abiola."]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Who was the presumed winner of Nigeria’s annulled 12 June 1993 presidential election?",
    "Moshood Kashimawo Abiola",
    ["m k o abiola","mk o abiola","mko abiola"],
    ["He was a businessman and philanthropist.","He ran on the Social Democratic Party platform."]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian jurist served as the first Chief Justice of Nigeria after independence?",
    "Adetokunbo Ademola",
    ["sir adetokunbo ademola"],
    ["He served from 1958 to 1972.","He was the son of the Alake of Egbaland."]
  ],
  [
    "hard",
    "literature",
    "nigeria",
    "Which Nigerian author wrote the novel The Palm-Wine Drinkard?",
    "Amos Tutuola",
    ["amos"],
    ["It was published in 1952.","It draws on Yoruba folklore."]
  ],
  [
    "hard",
    "literature",
    "nigeria",
    "Which Nigerian poet wrote the collection The Anvil and the Hammer?",
    "Gabriel Okara",
    ["okara"],
    ["He was also a novelist.","He was from Bayelsa State."]
  ],
  [
    "hard",
    "literature",
    "nigeria",
    "Which Nigerian writer wrote the novel The Voice?",
    "Gabriel Okara",
    ["okara"],
    ["The novel was published in 1964.","It is known for its experimental use of language."]
  ],
  [
    "hard",
    "personality",
    "nigeria",
    "Which Nigerian educationist founded the University of Nigeria, Nsukka as its first vice-chancellor?",
    "George M. Johnson",
    ["george johnson"],
    ["The university opened in 1960.","It was inspired by the land-grant university model."]
  ],
  [
    "hard",
    "geography",
    "nigeria",
    "Which Nigerian state is home to the Idanre Hills?",
    "Ondo State",
    ["ondo"],
    ["The hills contain historic settlements and shrines.","They are near Akure."]
  ],
  [
    "hard",
    "geography",
    "nigeria",
    "Which Nigerian state contains the Awhum Waterfall and cave complex?",
    "Enugu State",
    ["enugu"],
    ["It is near Awhum town.","The site is associated with a monastery."]
  ],
  [
    "hard",
    "geography",
    "nigeria",
    "Which Nigerian state is home to the Owu Waterfall near Ife?",
    "Osun State",
    ["osun"],
    ["It is among the notable waterfalls in southwestern Nigeria.","It is in the Ife area."]
  ],
  [
    "hard",
    "culture",
    "nigeria",
    "Which Nigerian festival in Kano features a procession of decorated horses and riders during Eid celebrations?",
    "Durbar",
    ["kano durbar"],
    ["It is associated with emirate traditions.","It takes place around major Islamic festivals."]
  ],
  [
    "hard",
    "culture",
    "nigeria",
    "Which Nigerian cultural festival is associated with the Ekpe society and held in Calabar?",
    "Ekpe festival",
    ["ekpe"],
    ["It is linked to Efik cultural heritage.","The society is also found in neighbouring communities."]
  ],
  [
    "hard",
    "artist",
    "nigeria",
    "Which Nigerian singer and songwriter is known for the album African Queen and the stage name 2Baba?",
    "2Baba",
    ["2face idibia","innocent idibia"],
    ["He was formerly known as 2Face.","He is from Jos, Plateau State."]
  ],
  [
    "hard",
    "artist",
    "nigeria",
    "Which Nigerian musician released the album Mushin 2 Mo'Hits?",
    "Wande Coal",
    ["oluwasunkanmi david omar"],
    ["He was once signed to Mo' Hits Records.","The album was released in 2009."]
  ],
  [
    "hard",
    "artist",
    "nigeria",
    "Which Nigerian rapper released the album YBNL in 2012?",
    "Olamide",
    ["olamide adedeji"],
    ["He founded YBNL Nation.","He is known for Yoruba-language rap."]
  ],
  [
    "hard",
    "sport",
    "nigeria",
    "Which Nigerian athlete won silver in the women’s 100 metres hurdles at the 1999 World Championships?",
    "Glory Alozie",
    ["alozie"],
    ["She later represented Spain.","She was born in Nigeria."]
  ],
  [
    "hard",
    "sport",
    "nigeria",
    "Which Nigerian footballer won the African Footballer of the Year award in 1993?",
    "Rashidi Yekini",
    ["yekini"],
    ["He was a prolific striker.","He scored Nigeria’s first World Cup goal in 1994."]
  ],
  [
    "hard",
    "food",
    "nigeria",
    "Which northern Nigerian dish is made from steamed balls of fermented millet or sorghum flour?",
    "Fura",
    ["fura da nono"],
    ["It is often served with fermented milk.","It is popular in northern Nigeria."]
  ],
  [
    "hard",
    "food",
    "nigeria",
    "Which Nigerian dish is a spicy, peppery broth traditionally prepared with assorted meat and local spices?",
    "Nkwobi",
    ["ukwu"],
    ["It is often served as a special delicacy.","It is commonly made with cow foot."]
  ],
  [
    "hard",
    "food",
    "nigeria",
    "Which Nigerian delicacy is made from cow foot cooked in a thick palm-oil-based sauce?",
    "Nkwobi",
    ["nkwobi"],
    ["It is often served in bars and restaurants.","It is associated with southeastern Nigerian cuisine."]
  ],
  [
    "hard",
    "car",
    "international",
    "Which Italian automaker makes the 911 and Cayenne?",
    "Porsche",
    ["porsche ag"],
    ["Its headquarters are in Stuttgart, Germany.","The 911 is one of its best-known models."]
  ],
  [
    "hard",
    "country",
    "international",
    "Which country was formerly known as Persia?",
    "Iran",
    ["islamic republic of iran"],
    ["It is in western Asia.","The official international use of the name Iran was adopted in 1935."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which colonial administrator chaired the 1950 constitutional conference that preceded the Macpherson Constitution?",
    "John Macpherson",
    ["sir john macpherson"],
    ["He was Governor of Nigeria.","The constitution was named after him."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which Nigerian political party won the 1959 federal election and formed the first independent government?",
    "Northern People's Congress",
    ["npc"],
    ["It was led by Ahmadu Bello and Tafawa Balewa.","Its initials were NPC."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which Nigerian political party formed the opposition in the first federal parliament after the 1959 election?",
    "National Council of Nigeria and the Cameroons",
    ["ncnc"],
    ["It was associated with Nnamdi Azikiwe.","It later became the National Council of Nigerian Citizens."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which Nigerian political party was led by Obafemi Awolowo during the First Republic?",
    "Action Group",
    ["ag"],
    ["It was strongest in the Western Region.","Its leader was a prominent nationalist."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian jurist chaired the 1975 Constitution Drafting Committee?",
    "Chief Rotimi Williams",
    ["rotimi williams"],
    ["The committee’s work informed the 1979 Constitution.","He was a leading Nigerian lawyer."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian economist served as the first African Director-General of the World Trade Organization?",
    "Ngozi Okonjo-Iweala",
    ["ngozi okonjo-iweala","ngozi"],
    ["She took office in 2021.","She previously served as Nigeria’s finance minister."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian diplomat was elected Secretary-General of the Commonwealth in 1989 and took office in 1990?",
    "Emeka Anyaoku",
    ["chief emeka anyaoku"],
    ["He served until 2000.","He was born in Obosi, Anambra State."]
  ],
  [
    "extreme",
    "history",
    "nigeria",
    "Which Nigerian constitutional conference produced the 1979 presidential system of government?",
    "Constitution Drafting Committee and Constituent Assembly",
    ["1978 constituent assembly"],
    ["The 1979 Constitution established an executive presidency.","The transition was overseen by the military government."]
  ],
  [
    "extreme",
    "literature",
    "nigeria",
    "Which Nigerian novelist wrote the novel The Stillborn?",
    "Zaynab Alkali",
    ["zainab alkali"],
    ["It was published in 1984.","She is a Nigerian writer and academic."]
  ],
  [
    "extreme",
    "literature",
    "nigeria",
    "Which Nigerian author wrote the novel The Last Duty?",
    "Isidore Okpewho",
    ["okpewho"],
    ["It was published in 1976.","He was also a scholar of oral literature."]
  ],
  [
    "extreme",
    "personality",
    "nigeria",
    "Which Nigerian scholar wrote Myth, Literature and the African World?",
    "Wole Soyinka",
    ["soyinka"],
    ["The book was published in 1976.","It examines African literature and cultural thought."]
  ],
  [
    "extreme",
    "geography",
    "nigeria",
    "Which Nigerian river basin contains the Hadejia-Nguru wetlands?",
    "Komadugu-Yobe River system",
    ["komadugu yobe","yobe river basin"],
    ["The wetlands span parts of Jigawa and Yobe States.","They are important for migratory birds."]
  ],
  [
    "extreme",
    "geography",
    "nigeria",
    "Which Nigerian state is home to the Ngwo Pine Forest and caves?",
    "Enugu State",
    ["enugu"],
    ["The attraction is near Enugu city.","It includes a waterfall and cave."]
  ],
  [
    "extreme",
    "culture",
    "nigeria",
    "Which ancient Nigerian culture is associated with the terracotta heads discovered around the Jos Plateau region?",
    "Nok culture",
    ["nok"],
    ["It flourished in central Nigeria in the first millennium BCE and CE.","Its terracotta sculptures are among Africa’s earliest known figurative sculptures."]
  ],
  [
    "extreme",
    "culture",
    "nigeria",
    "Which Nigerian kingdom is associated with the bronze plaques and royal heads displayed in the Benin court tradition?",
    "Benin Kingdom",
    ["kingdom of benin","edo kingdom"],
    ["Its artistic tradition flourished in present-day Edo State.","The works include cast brass and bronze objects."]
  ],
  [
    "extreme",
    "artist",
    "nigeria",
    "Which Nigerian musician is widely credited with creating the juju music style known as jùjú?",
    "Tunde King",
    ["isaac olubunmi thomas"],
    ["He was an early pioneer of Yoruba popular music.","His work helped shape modern juju."]
  ],
  [
    "extreme",
    "artist",
    "nigeria",
    "Which Nigerian musician released the highlife song Guitar Boy?",
    "Sir Victor Uwaifo",
    ["victor uwaifo"],
    ["He was also a sculptor and professor.","He was known for the song Joromi."]
  ],
  [
    "extreme",
    "sport",
    "nigeria",
    "Which Nigerian athlete won bronze in the women’s 200 metres at the 1996 Atlanta Olympics?",
    "Mary Onyali",
    ["mary onyali omagbemi"],
    ["She competed in five Olympic Games.","She was one of Nigeria’s leading sprinters."]
  ],
  [
    "extreme",
    "sport",
    "nigeria",
    "Which Nigerian sprinter won the women’s 100 metres at the 1998 African Championships in Athletics?",
    "Mary Onyali",
    ["mary onyali omagbemi"],
    ["She represented Nigeria at five Olympic Games.","She won an Olympic bronze medal in 1996."]
  ],
  [
    "extreme",
    "food",
    "nigeria",
    "Which Nigerian soup is prepared with fresh or dried fish, assorted meat and palm fruit extract in the Niger Delta?",
    "Banga soup",
    ["delta banga"],
    ["It is also known as palm nut soup.","It is commonly eaten with starch."]
  ],
  [
    "extreme",
    "food",
    "nigeria",
    "Which Nigerian food is made by fermenting and steaming grated cassava in leaves, common in parts of the southeast?",
    "Abacha",
    ["african salad"],
    ["It is also called African salad.","It is often mixed with palm oil, ugba and spices."]
  ],
  [
    "extreme",
    "car",
    "international",
    "Which British luxury automaker produces the Phantom and Cullinan?",
    "Rolls-Royce",
    ["rolls royce motor cars"],
    ["Its Spirit of Ecstasy is a famous hood ornament.","The company is headquartered in Goodwood, England."]
  ],
  [
    "extreme",
    "country",
    "international",
    "Which country was formerly known as Upper Volta?",
    "Burkina Faso",
    ["republic of burkina faso"],
    ["It adopted its current name in 1984.","It is a landlocked country in West Africa."]
  ],
  ["easy","capital","nigeria","What is the capital city of Nigeria?","Abuja",["federal capital territory"],["It became Nigeria’s capital in 1991.","It is located in the Federal Capital Territory."]],
  ["easy","geography","nigeria","How many states make up the Federal Republic of Nigeria?","36",["thirty six","thirty-six"],["The Federal Capital Territory is counted separately.","The number is more than thirty and fewer than forty."]],
  ["easy","language","nigeria","What is the official language of Nigeria?","English",["the english language"],["It is widely used in government and formal education.","It was inherited from the colonial period."]],
  ["easy","currency","nigeria","Which monetary unit is used for everyday transactions in Nigeria?","Naira",["nigerian naira","₦"],["Its symbol is ₦.","One naira is subdivided into 100 kobo."]],
  ["easy","geography","nigeria","How many Local Government Areas does Nigeria have?","774",["seven hundred and seventy four","seven hundred seventy four"],["They are spread across the 36 states and the FCT.","The number is commonly used in descriptions of Nigeria’s administrative structure."]],
  ["normal","sport","nigeria","In which year did Nigeria first compete at the Summer Olympic Games?","1952",["nineteen fifty two"],["The host city was Helsinki.","It was the Games held in Finland."]],
  ["normal","sport","nigeria","Which Nigerian boxer won the country’s first Olympic medal?","Nojim Maiyegun",["nojim"],["He won a boxing bronze medal.","The medal came at the 1964 Tokyo Olympics."]],
  ["normal","sport","nigeria","Which Nigerian athlete won the women’s long jump at the 1996 Atlanta Olympics?","Chioma Ajunwa",["chioma"],["She became Nigeria’s first individual Olympic champion.","Her winning event was a field event, not a track race."]],
  ["normal","landmark","nigeria","Which Nigerian cultural site was added to the UNESCO World Heritage List in 2005?","Osun-Osogbo Sacred Grove",["osun osogbo sacred grove","osun osogbo"],["It is in Osogbo, Osun State.","It is associated with the river goddess Osun."]],
  ["normal","history","nigeria","In which year was the Nigeria Olympic Committee formed?","1951",["nineteen fifty one"],["It was formed before Nigeria’s first Olympic appearance.","The organisation is Nigeria’s National Olympic Committee."]],
  ["hard","sport","nigeria","Which Nigerian athlete won bronze in the women’s 400 metres at the 1996 Atlanta Olympics?","Falilat Ogunkoya",["falilat"],["She also won silver as part of the women’s 4 × 400 metres relay team.","Her individual event was one lap of the track."]],
  ["hard","sport","nigeria","Which Nigerian team won men’s football gold at the 1996 Atlanta Olympics?","Nigeria Olympic football team",["dream team","nigeria dream team"],["The team defeated Argentina in the final.","It was Nigeria’s first Olympic football gold."]],
  ["hard","history","nigeria","Which Summer Olympic Games did Nigeria boycott?","Montreal 1976",["1976 montreal olympics","1976 summer olympics"],["The Games were held in Canada.","The boycott was part of a wider African-led protest."]],
  ["hard","landmark","nigeria","In which local government area is the Sukur Cultural Landscape located?","Madagali",["madagali local government area"],["It is in Adamawa State.","The site lies in the Mandara Mountains near the Cameroon border."]],
  ["hard","sport","nigeria","Which Nigerian athlete won silver in the women’s 100 metres hurdles at the 2000 Sydney Olympics?","Glory Alozie",["alozie"],["She represented Nigeria at the Games.","Her event involves sprinting over ten hurdles."]],
  ["extreme","landmark","nigeria","In which year was the Sukur Cultural Landscape inscribed on the UNESCO World Heritage List?","1999",["nineteen ninety nine"],["It was Nigeria’s first property on the World Heritage List.","The inscription recognises its cultural landscape."]],
  ["extreme","landmark","nigeria","Which three UNESCO criteria were used to inscribe the Sukur Cultural Landscape?","Criteria iii, v and vi",["iii v vi","criteria 3 5 and 6","criteria three five and six"],["The criteria concern cultural tradition, land use and spiritual significance.","The Roman numerals are three, five and six."]],
  ["extreme","culture","nigeria","What historic industrial activity is especially documented by the remains at Sukur?","Iron smelting",["iron production","iron working"],["The site contains remains of furnaces.","The activity supported trade and the settlement’s economy."]],
  ["extreme","culture","nigeria","What title is used for the traditional political and spiritual head of the Sukur community?","Hidi",["the hidi"],["The person’s palace stands on the hill above the villages.","The title is identified in UNESCO’s description of the site."]],
  ["extreme","landmark","nigeria","What is the area of the core zone of the Sukur Cultural Landscape, in hectares?","764.4 hectares",["764.4 ha","764.4"],["UNESCO lists the property’s core zone separately from its buffer zone.","The figure is just over 760 hectares."]]
,
  ["easy","landmark","nigeria","In which Nigerian state is Zuma Rock located?","Niger State",["niger"],["It stands along the Kaduna–Abuja highway.","It is a prominent inselberg near the Federal Capital Territory."]],
  ["easy","landmark","nigeria","In which Nigerian state are the Ogbunike Caves located?","Anambra State",["anambra"],["The caves are in southeastern Nigeria.","They are listed among Nigeria’s heritage sites."]],
  ["easy","landmark","nigeria","Which Nigerian city is associated with the famous ancient city walls on UNESCO’s tentative list?","Kano",["kano city"],["The walls surround a historic northern Nigerian city.","The city is also known for its old emir’s palace."]],
  ["easy","landmark","nigeria","In which Nigerian state are the Idanre Hills located?","Ondo State",["ondo"],["The hills overlook the town of Idanre.","They are known for dramatic granite formations."]],
  ["easy","landmark","nigeria","Which Nigerian state is home to the Arochukwu Long Juju cave complex?","Abia State",["abia"],["Arochukwu is a historic town in southeastern Nigeria.","The site is associated with the Aro Confederacy."]],
  ["easy","landmark","nigeria","In which state is the historic Benin Iya earthwork system located?","Edo State",["edo"],["It is associated with the Benin Kingdom.","The name refers to a large defensive earthwork."]],
  ["easy","landmark","nigeria","Which Nigerian state is home to the Alok Ikom Stone Monoliths?","Cross River State",["cross river","cross river state"],["They are found in Ikom area.","The monuments are carved stone monoliths."]],
  ["easy","landmark","nigeria","In which Nigerian state is the Olumo Rock tourist site located?","Ogun State",["ogun"],["It is in Abeokuta.","The rock was used as a refuge during inter-tribal wars."]],
  ["easy","landmark","nigeria","Which Nigerian state contains the famous Erin-Ijesha Waterfalls?","Osun State",["osun"],["The falls are also called Olumirin Waterfalls.","They are near the town of Erin-Ijesha."]],
  ["normal","landmark","nigeria","Which Nigerian heritage site is a vast system of earthworks associated with the ancient Benin Kingdom?","Benin Iya",["benin iya","iya of benin"],["It is on Nigeria’s UNESCO tentative list.","It is associated with the historic Benin Kingdom."]],
  ["normal","landmark","nigeria","Which Nigerian heritage site is a large earthwork system associated with the Ijebu people?","Sungbo’s Eredo",["sungbos eredo","sungbo eredo"],["It is in present-day Ogun State.","It is one of Nigeria’s UNESCO tentative-list properties."]],
  ["normal","landmark","nigeria","Which Nigerian heritage site is known for its ancient city walls and is on UNESCO’s tentative list?","Ancient Kano City Walls",["kano city walls","ancient kano walls"],["The walls surround historic Kano.","The tentative-list entry includes associated sites."]],
  ["normal","landmark","nigeria","Which Nigerian cave attraction is located in Anambra State and is known for its underground chambers?","Ogbunike Caves",["ogbunike cave"],["The caves are near Ogbunike town.","They are recognised as a national monument."]],
  ["normal","history","nigeria","On what date did Nigeria ratify the UNESCO World Heritage Convention?","23 October 1974",["23/10/1974","october 23 1974"],["The date is recorded by UNESCO.","Nigeria ratified the convention in the 1970s."]],
  ["normal","sport","nigeria","Which city hosted the first Olympic Games in which Nigeria competed?","Helsinki",["helsinki finland"],["The Games took place in 1952.","The city is the capital of Finland."]],
  ["normal","sport","nigeria","Which sport produced Nigeria’s first Olympic medal in 1964?","Boxing",["boxing"],["The medal was won in Tokyo.","Nojim Maiyegun was the Nigerian athlete."]],
  ["normal","sport","nigeria","Which Nigerian athlete won the women’s 100 metres hurdles silver medal at the 2000 Sydney Olympics?","Glory Alozie",["glory"],["She competed in the hurdles.","She later represented Spain internationally."]],
  ["normal","sport","nigeria","Which Nigerian athlete won a bronze medal in the women’s 200 metres at the 1992 Barcelona Olympics?","Mary Onyali",["mary onyali omagbemi"],["She also won a bronze in the same event in 1996.","She competed in five Olympic Games."]],
  ["normal","sport","nigeria","Which Nigerian wrestler won silver at the Tokyo 2020 Olympics?","Blessing Oborududu",["blessing"],["She competed in women’s freestyle wrestling.","It was Nigeria’s first Olympic wrestling medal."]],
  ["hard","sport","nigeria","Which Nigerian athlete won the women’s long jump bronze medal at the Tokyo 2020 Olympics?","Ese Brume",["ese"],["She reached the podium in athletics.","The event took place at the 2020 Games held in 2021."]],
  ["hard","sport","nigeria","Which Nigerian hurdler won the women’s 100 metres hurdles at the 2022 World Athletics Championships?","Tobi Amusan",["amusan"],["She set a world record in the semi-final.","She became Nigeria’s first world outdoor athletics champion."]],
  ["hard","sport","nigeria","Which Nigerian athlete won bronze in the men’s triple jump at the inaugural World Athletics Championships in 1983?","Ajayi Agbebaku",["ajayi"],["The championship was held in Helsinki.","His event is contested in three consecutive phases of a jump."]],
  ["hard","sport","nigeria","Which Nigerian quarter-miler won silver in the men’s 400 metres at the 1987 World Championships?","Innocent Egbunike",["egbunike"],["He was a leading Nigerian sprinter in the 1980s.","His event is one lap of a standard outdoor track."]],
  ["hard","sport","nigeria","Which Nigerian women’s relay team won silver in the 4 × 400 metres at the 1996 Atlanta Olympics?","Nigeria women’s 4 × 400 metres relay team",["nigeria 4x400 relay","falilat ogunkoya relay team"],["Falilat Ogunkoya was part of the team.","The race is contested by four runners each covering one lap."]],
  ["hard","history","nigeria","Which Nigerian Olympic gold-medal winning football side from 1996 is popularly called the Dream Team?","Nigeria Olympic football team",["dream team"],["It won the men’s tournament in Atlanta.","It defeated Argentina in the final."]],
  ["extreme","sport","nigeria","Why was Nigeria’s men’s 4 × 400 metres relay team awarded the 2000 Olympic gold medal years after the Sydney Games?","The original winning team was disqualified for doping",["usa team disqualified for doping","the united states team was disqualified"],["The result was upgraded after a later disqualification.","Nigeria’s relay team had originally finished second."]],
  ["extreme","sport","nigeria","Who was the first Nigerian male athlete to compete at the Winter Olympic Games?","Samuel Ikpefan",["samuel"],["He competed in cross-country skiing.","His Winter Olympic appearance was at Beijing 2022."]],
  ["extreme","sport","nigeria","Which Nigerian athlete competed in the 100 metres hurdles at London 2012 before later piloting the country’s first Olympic women’s bobsleigh team?","Seun Adigun",["seun"],["She competed at the PyeongChang 2018 Winter Olympics.","She was the pilot of the two-woman bobsleigh."]],
  ["extreme","sport","nigeria","How many Olympic gold medals has Nigeria won according to the country’s Olympic record through Paris 2024?","Three",["3"],["The first two came at Atlanta 1996.","The third was awarded to the men’s 4 × 400 metres relay after a later disqualification."]]
,
  ["easy","literature","nigeria","Which Nigerian novelist wrote the novel Efuru?","Flora Nwapa",["flora"],["The novel was published in 1966.","She was an influential Nigerian woman writer."]],
  ["easy","literature","nigeria","Which Nigerian author wrote The Joys of Motherhood?","Buchi Emecheta",["buchi"],["The novel explores motherhood and women’s lives in Lagos.","She was born in Lagos in 1944."]],
  ["easy","literature","nigeria","Who wrote the Nigerian stage play The Gods Are Not to Blame?","Ola Rotimi",["ola"],["The play adapts a famous Greek tragedy to an African setting.","He was a Nigerian playwright and theatre director."]],
  ["easy","literature","nigeria","Which Nigerian writer became the first African Nobel laureate in Literature?","Wole Soyinka",["soyinka"],["He received the prize in 1986.","He is also a playwright and poet."]],
  ["easy","culture","nigeria","Which Nigerian city was named UNESCO World Book Capital in 2014?","Port Harcourt",["portharcourt"],["It is the capital of Rivers State.","The designation recognises its literary and reading activities."]],
  ["normal","literature","nigeria","Which Nigerian writer won the Booker Prize in 1991 for The Famished Road?","Ben Okri",["benjamin okri"],["The novel blends realism with mythic elements.","He was 32 when he won the prize."]],
  ["normal","literature","nigeria","Which Nigerian author became the first Nigerian winner of the Caine Prize in 2001?","Helon Habila",["helon"],["He won for the story Love Poems.","The prize recognises African writing in English."]],
  ["normal","literature","nigeria","Which novel by Chimamanda Ngozi Adichie won the Orange Broadband Prize for Fiction in 2007?","Half of a Yellow Sun",["half yellow sun"],["The story is set during the Nigerian Civil War.","It is her second novel."]],
  ["normal","artist","nigeria","Which Nigerian highlife musician founded the Caban Bamboo Club in Lagos?","Bobby Benson",["benson"],["The club became an important Lagos music venue.","He was a pioneer of Nigerian highlife."]],
  ["normal","artist","nigeria","Which Nigerian juju musician introduced the accordion into the genre’s modern band sound?","I.K. Dairo",["ik dairo","isaiah kehinde dairo","isaiah kehinde"],["He led the Blue Spots band.","He was awarded an MBE in 1963."]],
  ["hard","artist","nigeria","Which musician is widely credited with coining the term Juju Music in the 1930s?","Tunde King",["baba tunde king"],["He was an early Lagos palm-wine guitarist.","His recordings helped shape Yoruba popular music."]],
  ["hard","artist","nigeria","Which Nigerian highlife musician was popularly known as Cardinal Rex Lawson?","Rex Lawson",["cardinal rex lawson","rex"],["He led the Rivers Men band.","He was a major highlife singer from the Niger Delta."]],
  ["hard","literature","nigeria","Which Nigerian novelist wrote The Concubine, published in 1966?","Elechi Amadi",["elechi"],["The novel is set in an Igbo village community.","He was also a poet and playwright."]],
  ["hard","literature","nigeria","Which Nigerian poet and novelist wrote The Voice, published in 1964?","Gabriel Okara",["okara"],["The novel is known for its experimental use of English.","He was also a poet."]],
  ["hard","literature","nigeria","Which Nigerian writer authored the historical novel The Passport of Mallam Ilia?","Cyprian Ekwensi",["cyprian"],["The novel is set in a pre-colonial West African context.","He also wrote Jagua Nana."]],
  ["extreme","literature","nigeria","In which year did Wole Soyinka receive the Nobel Prize in Literature?","1986",["nineteen eighty six"],["He was the first African laureate in the category.","The award recognised his literary work."]],
  ["extreme","literature","nigeria","In which year did Ben Okri win the Booker Prize for The Famished Road?","1991",["nineteen ninety one"],["He was 32 years old at the time.","The novel was published in 1991."]],
  ["extreme","literature","nigeria","In which year did Chimamanda Ngozi Adichie win the Orange Prize for Half of a Yellow Sun?","2007",["two thousand and seven"],["The award was for fiction.","The novel concerns the Biafran War."]],
  ["extreme","literature","nigeria","In which year did Helon Habila become the first Nigerian to win the Caine Prize?","2001",["two thousand and one"],["He won for Love Poems.","The Caine Prize is associated with African writing."]],
  ["extreme","culture","nigeria","In which year was Port Harcourt designated UNESCO World Book Capital?","2014",["two thousand and fourteen"],["It became the 14th city to receive the designation.","The programme promotes books, reading and literacy."]]

];

export const GUESS_QUESTIONS = Object.freeze(rows.map(([difficulty, category, region, prompt, answer, acceptedAnswers, hints], index) => Object.freeze({
  id: 'GSS-' + String(index + 1).padStart(4, '0'),
  difficulty, category, region, prompt, answer, acceptedAnswers, hints,
  reviewStatus: 'initial-seed'
})));

export const GUESS_DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard', 'extreme']);
export default GUESS_QUESTIONS;
