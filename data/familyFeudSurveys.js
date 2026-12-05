const scores = [35,25,18,12,10];
const rows = [
  [
    "Name something people do immediately after waking up.",
    [
      "Check their phone",
      "Use the bathroom",
      "Brush their teeth",
      "Pray",
      "Drink water"
    ]
  ],
  [
    "Name a food people expect at a Nigerian party.",
    [
      "Jollof rice",
      "Fried rice",
      "Chicken",
      "Small chops",
      "Moi moi"
    ]
  ],
  [
    "Name something people take to the beach.",
    [
      "Towel",
      "Swimsuit",
      "Sunscreen",
      "Water",
      "Snacks"
    ]
  ],
  [
    "Name a common reason someone arrives late.",
    [
      "Traffic",
      "Overslept",
      "Transport problems",
      "Rain",
      "Getting ready"
    ]
  ],
  [
    "Name something you commonly find in a Nigerian living room.",
    [
      "Television",
      "Sofa",
      "Fan",
      "Curtains",
      "Remote control"
    ]
  ],
  [
    "What do people commonly use their phones for?",
    [
      "Calls",
      "Messaging",
      "Social media",
      "Taking photos",
      "Banking"
    ]
  ],
  [
    "Name a reason someone might cancel plans.",
    [
      "Feeling sick",
      "Work commitment",
      "No money",
      "Bad weather",
      "Feeling tired"
    ]
  ],
  [
    "Name something you expect at a wedding.",
    [
      "Wedding cake",
      "Rings",
      "Wedding dress",
      "Food",
      "Music"
    ]
  ],
  [
    "Name something commonly kept in a refrigerator.",
    [
      "Water",
      "Leftovers",
      "Vegetables",
      "Eggs",
      "Drinks"
    ]
  ],
  [
    "Name something a student carries in a school bag.",
    [
      "Books",
      "Pens",
      "Notebooks",
      "Phone",
      "Lunch"
    ]
  ],
  [
    "Name a popular Nigerian breakfast.",
    [
      "Bread and tea",
      "Akara and pap",
      "Yam and egg",
      "Moi moi",
      "Oats"
    ]
  ],
  [
    "What do people do when public power goes off?",
    [
      "Start a generator",
      "Find a phone charger",
      "Complain",
      "Open the windows",
      "Go to sleep"
    ]
  ],
  [
    "Name something people save money to buy or pay for.",
    [
      "Rent",
      "A car",
      "A house",
      "School fees",
      "A holiday"
    ]
  ],
  [
    "Name a common household chore.",
    [
      "Washing dishes",
      "Sweeping",
      "Doing laundry",
      "Cooking",
      "Mopping"
    ]
  ],
  [
    "Name something people forget when leaving home.",
    [
      "Phone",
      "Keys",
      "Wallet",
      "Charger",
      "ID card"
    ]
  ],
  [
    "Name something you are likely to buy at a local market.",
    [
      "Tomatoes",
      "Pepper",
      "Onions",
      "Rice",
      "Fish"
    ]
  ],
  [
    "Give a reason someone may not answer a phone call.",
    [
      "They are busy",
      "Phone is on silent",
      "Battery is dead",
      "They are driving",
      "They are asleep"
    ]
  ],
  [
    "What do people commonly do at weekends?",
    [
      "Rest",
      "Visit friends",
      "Attend church",
      "Go shopping",
      "Do house chores"
    ]
  ],
  [
    "Name something you see at a birthday party.",
    [
      "Cake",
      "Music",
      "Food",
      "Balloons",
      "Gifts"
    ]
  ],
  [
    "Name something people check before travelling.",
    [
      "Ticket",
      "Luggage",
      "Money",
      "Weather",
      "ID or passport"
    ]
  ],
  [
    "What job do children commonly say they want when they grow up?",
    [
      "Doctor",
      "Footballer",
      "Pilot",
      "Teacher",
      "Police officer"
    ]
  ],
  [
    "Name something commonly found in an office.",
    [
      "Computer",
      "Desk",
      "Chair",
      "Printer",
      "Files"
    ]
  ],
  [
    "Why do people use the internet?",
    [
      "Social media",
      "Work",
      "Research",
      "Online shopping",
      "Streaming videos"
    ]
  ],
  [
    "Name something you find on a dining table.",
    [
      "Plates",
      "Cups",
      "Food",
      "Cutlery",
      "Water"
    ]
  ],
  [
    "What do people do while stuck in traffic?",
    [
      "Listen to music",
      "Make phone calls",
      "Scroll social media",
      "Take a nap",
      "Honk the horn"
    ]
  ],
  [
    "Name something people commonly borrow.",
    [
      "Money",
      "Phone charger",
      "Pen",
      "Clothes",
      "Book"
    ]
  ],
  [
    "What can make a home feel comfortable?",
    [
      "Air conditioning or fan",
      "Comfortable sofa",
      "Clean rooms",
      "Good lighting",
      "Nice curtains"
    ]
  ],
  [
    "Name something someone takes to the gym.",
    [
      "Water bottle",
      "Towel",
      "Headphones",
      "Workout clothes",
      "Trainers"
    ]
  ],
  [
    "Name something people buy when moving into a new home.",
    [
      "Mattress",
      "Fridge",
      "Sofa",
      "Cooking stove",
      "Curtains"
    ]
  ],
  [
    "What might someone do after an argument?",
    [
      "Apologise",
      "Keep quiet",
      "Call a friend",
      "Walk away",
      "Pray"
    ]
  ],
  [
    "Name an ingredient commonly used in Nigerian soup.",
    [
      "Meat",
      "Fish",
      "Vegetables",
      "Pepper",
      "Crayfish"
    ]
  ],
  [
    "Name something a traveller needs at the airport.",
    [
      "Passport",
      "Luggage",
      "Boarding pass",
      "Phone",
      "Neck pillow"
    ]
  ],
  [
    "What do people commonly do when it starts raining?",
    [
      "Stay indoors",
      "Use an umbrella",
      "Close the windows",
      "Sleep",
      "Watch a movie"
    ]
  ],
  [
    "Name a sign that someone is hungry.",
    [
      "Stomach rumbling",
      "Looking for food",
      "Getting irritable",
      "Asking what is to eat",
      "Looking for snacks"
    ]
  ],
  [
    "What do people commonly do before going to bed?",
    [
      "Brush their teeth",
      "Use their phone",
      "Pray",
      "Set an alarm",
      "Lock the doors"
    ]
  ],
  [
    "Name something that can make a person smile.",
    [
      "Good news",
      "A funny joke",
      "Love",
      "Receiving money",
      "A compliment"
    ]
  ],
  [
    "What helps make a wedding memorable?",
    [
      "The couple",
      "Good food",
      "Great music",
      "Beautiful outfits",
      "Dancing"
    ]
  ],
  [
    "Name something to pack for a road trip.",
    [
      "Snacks",
      "Water",
      "Phone charger",
      "Playlist",
      "Travel pillow"
    ]
  ],
  [
    "Name something commonly found in a bathroom.",
    [
      "Soap",
      "Towel",
      "Toothpaste",
      "Toothbrush",
      "Bucket"
    ]
  ],
  [
    "What might someone do when their phone battery is low?",
    [
      "Find a charger",
      "Use a power bank",
      "Turn on battery saver",
      "Reduce screen brightness",
      "Switch off mobile data"
    ]
  ],
  [
    "What do people commonly do on social media?",
    [
      "Post photos",
      "Chat",
      "Watch videos",
      "Read news",
      "Shop"
    ]
  ],
  [
    "Name a popular Nigerian street food.",
    [
      "Suya",
      "Akara",
      "Roasted corn",
      "Puff-puff",
      "Boli"
    ]
  ],
  [
    "What might people do on a first date?",
    [
      "Go out to eat",
      "Talk and get to know each other",
      "Watch a movie",
      "Take a walk",
      "Get coffee"
    ]
  ],
  [
    "Name something people often complain about.",
    [
      "Traffic",
      "High prices",
      "Poor network",
      "Power cuts",
      "Bad weather"
    ]
  ],
  [
    "Name something you see during a football match.",
    [
      "Football",
      "Referee",
      "Goalposts",
      "Fans",
      "Team jerseys"
    ]
  ],
  [
    "Name something you find in a hair salon.",
    [
      "Comb",
      "Mirror",
      "Hair dryer",
      "Scissors",
      "Shampoo"
    ]
  ],
  [
    "What do people do when they are bored?",
    [
      "Watch TV",
      "Scroll on their phone",
      "Sleep",
      "Listen to music",
      "Eat"
    ]
  ],
  [
    "Name a quality people look for in a partner.",
    [
      "Honesty",
      "Kindness",
      "Loyalty",
      "Sense of humour",
      "Respect"
    ]
  ],
  [
    "What do people do to stay healthy?",
    [
      "Exercise",
      "Drink water",
      "Eat fruits",
      "Sleep well",
      "Wash their hands"
    ]
  ],
  [
    "Name something people often misplace at home.",
    [
      "Keys",
      "TV remote",
      "Phone",
      "Socks",
      "Charger"
    ]
  ]
];

// Fifty ranked survey sets; every question totals 100 points.
export default rows.map(([q, answers]) => ({
  q,
  a: answers.map((answer, index) => [answer, scores[index]])
}));
