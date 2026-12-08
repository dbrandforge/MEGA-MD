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
    "What is the name of the Nigerian soup whose name refers to a draw or stretchy texture and is made with okra?",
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
    "Which Nigerian UNESCO World Heritage Site is located in Cross River State and is known for its monoliths?",
    "Sukur Cultural Landscape",
    ["sukur"],
    ["It is in Adamawa State, not Cross River State."]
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
    "Which Nigerian footballer captained the Super Eagles to the 1996 Olympic football gold medal?",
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
    ["The plateau is in the country’s southeast of the northern region.","It is known for high elevations and cool climate."]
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
    "Which northern Nigerian dish is a thick fermented millet or sorghum pudding often served with soup?",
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
    "personality",
    "nigeria",
    "Which Nigerian architect designed the National Theatre in Lagos?",
    "B. A. A. Ajayi",
    ["b a a ajayi","babatunde ajayi"],
    ["The theatre is in Iganmu, Lagos.","The building is a major cultural landmark."]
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
    "Which Nigerian musician released the album No Longer at Ease and is associated with the early Afrobeat scene?",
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
    "Which 1951 constitutional conference led to the Macpherson Constitution?",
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
    "Which northern Nigerian masquerade tradition is associated with the Hausa-Fulani communities and the Durbar festival?",
    "Horse parade",
    ["durbar horsemen","durbar"],
    ["The festival features elaborately dressed horsemen.","It is held during major Islamic celebrations in some emirates."]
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
];

export const GUESS_QUESTIONS = Object.freeze(rows.map(([difficulty, category, region, prompt, answer, acceptedAnswers, hints], index) => Object.freeze({
  id: 'GSS-' + String(index + 1).padStart(4, '0'),
  difficulty, category, region, prompt, answer, acceptedAnswers, hints,
  reviewStatus: 'initial-seed'
})));

export const GUESS_DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard', 'extreme']);
export default GUESS_QUESTIONS;
