// 500 distinct, category-labelled Family Feud survey prompts.
// Ranked answer boards are game-ready editorial suggestions, not claimed polling results.
const scores = [35,25,18,12,10];
const rows = [
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter check before leaving home?",
    [
      "Destination and route",
      "Traffic conditions",
      "Departure time",
      "Bus fare or transport money",
      "Weather forecast"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do when a bus is full?",
    [
      "Wait for the next bus",
      "Join another queue",
      "Take a different route",
      "Use a ride-hailing service",
      "Call someone for a pickup"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter complain about during rush hour?",
    [
      "Heavy traffic",
      "High bus fares",
      "Bad roads and potholes",
      "Reckless driving",
      "Long waiting times"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter carry for a long journey?",
    [
      "Water and snacks",
      "Phone and charger",
      "Travel documents or ticket",
      "Change of clothes",
      "Personal medication"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter ask a driver before boarding?",
    [
      "Where the bus is going",
      "How much the fare is",
      "Whether it stops at their destination",
      "When it will depart",
      "Whether there is space for luggage"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do when traffic stops moving?",
    [
      "Check an alternative route",
      "Call to say they will be late",
      "Get down and find another route",
      "Use a navigation app",
      "Wait for traffic to clear"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter look for at a bus park?",
    [
      "A bus going to their destination",
      "The departure time",
      "The fare",
      "A safe, recognised operator",
      "A seat or available space"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do after missing the last bus?",
    [
      "Call a ride-hailing service",
      "Find another transport route",
      "Ask about shared taxis",
      "Call a friend or relative",
      "Wait for morning"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter use to pay a transport fare?",
    [
      "Cash in small denominations",
      "Bank transfer",
      "Transport card",
      "Mobile payment",
      "USSD payment"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do when it starts raining at a bus stop?",
    [
      "Open an umbrella",
      "Find shelter",
      "Cover their bag",
      "Call a ride",
      "Wait for the rain to ease"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter forget before entering a taxi?",
    [
      "Their destination",
      "Their fare or payment",
      "Their phone",
      "Their bag",
      "A ride booking or vehicle details"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter notice about a careful driver?",
    [
      "Obeys traffic rules",
      "Drives at a safe speed",
      "Avoids phone use",
      "Keeps the vehicle maintained",
      "Treats passengers respectfully"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do to make a long journey easier?",
    [
      "Listen to music or a podcast",
      "Carry snacks and water",
      "Choose a comfortable seat",
      "Charge the phone beforehand",
      "Take planned rest stops"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter ask a stranger while finding a route?",
    [
      "Which direction to go",
      "Where to find a bus stop",
      "How far the destination is",
      "Which bus goes there",
      "How much the fare costs"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do when a vehicle breaks down?",
    [
      "Find another vehicle",
      "Inform the passengers",
      "Contact the transport operator",
      "Arrange a replacement ride",
      "Move luggage to safety"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter look for before travelling interstate?",
    [
      "A valid ticket or booking",
      "Departure time",
      "Destination terminal",
      "Reliable transport company",
      "Luggage allowance"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter keep close in a crowded vehicle?",
    [
      "Phone and wallet",
      "Handbag or backpack",
      "Travel documents",
      "Small valuables",
      "Luggage close at hand"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do when a driver takes a wrong turn?",
    [
      "Check the route on a map",
      "Tell the driver the correct direction",
      "Ask to stop safely",
      "Use GPS navigation",
      "Confirm the destination with the driver"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter buy at a motor park?",
    [
      "Bottled water",
      "Snacks",
      "Travel ticket",
      "Newspaper or magazine",
      "Phone accessories"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter check before using a ride-hailing service?",
    [
      "Driver and vehicle details",
      "Number plate",
      "Fare estimate",
      "Driver rating or reviews",
      "Pickup location"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do when there is no public transport?",
    [
      "Share a taxi",
      "Call a friend for a lift",
      "Walk to a busy transport stop",
      "Use a ride-hailing app",
      "Wait for a private shuttle"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter use to identify their bus?",
    [
      "Route number or destination sign",
      "Vehicle colour or make",
      "Transport company name",
      "Number plate",
      "Driver or conductor's description"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do to avoid losing luggage?",
    [
      "Label their bags",
      "Keep luggage beside them",
      "Use a secure luggage compartment",
      "Avoid leaving bags unattended",
      "Keep valuables in a smaller bag"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter expect from a conductor?",
    [
      "A clear fare",
      "A ticket or receipt",
      "Change",
      "The destination and route",
      "Help loading luggage"
    ]
  ],
  [
    "Nigerian transport",
    "In a Nigerian city, what might a commuter do after reaching their destination?",
    [
      "Collect their luggage",
      "Call someone to pick them up",
      "Find a connecting vehicle",
      "Check directions to the final address",
      "Notify someone they have arrived"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone serve a guest who arrives hungry?",
    [
      "Jollof rice",
      "Fried rice",
      "Egusi soup with swallow",
      "Beans and plantain",
      "Pepper soup"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone add to a pot of stew?",
    [
      "Tomatoes",
      "Pepper",
      "Onions",
      "Palm oil",
      "Seasoning cubes"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone order at a roadside bukka?",
    [
      "Jollof rice",
      "Amala and ewedu",
      "Rice and stew",
      "Pounded yam and egusi",
      "Pepper soup"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone choose for a quick breakfast?",
    [
      "Akara and pap",
      "Bread and tea",
      "Yam and egg",
      "Moi moi",
      "Ogi"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone request with a plate of rice?",
    [
      "Stew",
      "Fried plantain",
      "Beans",
      "Chicken or fish",
      "Vegetable salad"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone buy from a street food seller?",
    [
      "Roasted plantain",
      "Suya",
      "Akara",
      "Puff-puff",
      "Roasted corn"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone prepare for a large family?",
    [
      "Jollof rice",
      "Fried rice",
      "Pepper soup",
      "Egusi soup",
      "Moi moi"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone take to work for lunch?",
    [
      "Rice and stew",
      "Jollof rice",
      "Beans and plantain",
      "Yam and egg sauce",
      "Swallow and soup"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone serve at a naming ceremony?",
    [
      "Jollof rice",
      "Fried rice",
      "Pepper soup",
      "Small chops",
      "Moi moi"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone ask for when eating swallow?",
    [
      "Egusi soup",
      "Efo riro",
      "Okra soup",
      "Ogbono soup",
      "Afang soup"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone keep for a visitor who may arrive late?",
    [
      "Jollof rice",
      "Fried rice",
      "Rice and stew",
      "Pounded yam and soup",
      "Beans and plantain"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone choose when there is little time to cook?",
    [
      "Noodles",
      "Eggs",
      "Bread and tea",
      "Akara",
      "Leftover rice"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone look for at a local food market?",
    [
      "Tomatoes",
      "Pepper",
      "Onions",
      "Fresh fish",
      "Yam or cassava"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone pair with a cold drink?",
    [
      "Suya",
      "Roasted plantain",
      "Grilled fish",
      "Small chops",
      "Pepper soup"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone pack for a long bus trip?",
    [
      "Meat pie",
      "Gala or sausage roll",
      "Chin chin",
      "Groundnuts",
      "Puff-puff"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone serve to children after school?",
    [
      "Puff-puff",
      "Akara",
      "Moi moi",
      "Boiled yam",
      "Fruit"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone order at a beach outing?",
    [
      "Grilled fish",
      "Suya",
      "Roasted plantain",
      "Jollof rice",
      "Shawarma"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone prepare during a festive season?",
    [
      "Jollof rice",
      "Fried rice",
      "Pepper soup",
      "Chicken",
      "Moin-moin"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone buy as an evening snack?",
    [
      "Puff-puff",
      "Akara",
      "Boli (roasted plantain)",
      "Suya",
      "Chin chin"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone ask a caterer to include?",
    [
      "Jollof rice",
      "Fried rice",
      "Chicken",
      "Small chops",
      "Moi moi"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone choose at a hotel buffet?",
    [
      "Jollof rice",
      "Fried rice",
      "Grilled chicken",
      "Salad",
      "Pasta"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone make with leftover rice?",
    [
      "Fried rice",
      "Rice pancakes",
      "Rice balls",
      "Rice porridge",
      "Rice and egg"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone serve at a family reunion?",
    [
      "Jollof rice",
      "Pounded yam and soup",
      "Amala and ewedu",
      "Fried rice",
      "Pepper soup"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone look for at a night market?",
    [
      "Suya",
      "Grilled fish",
      "Roasted plantain",
      "Puff-puff",
      "Akara"
    ]
  ],
  [
    "Nigerian food",
    "At a Nigerian meal or food gathering, what might someone request when a meal is too spicy?",
    [
      "Water",
      "Yoghurt",
      "Fruit",
      "Bread",
      "Plain rice"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer bargain over before paying?",
    [
      "Tomatoes",
      "Pepper",
      "Onions",
      "Rice",
      "Fresh fish"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer inspect carefully before buying?",
    [
      "Fresh fish",
      "Meat",
      "Tomatoes",
      "Eggs",
      "Fruit"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer ask a trader to measure?",
    [
      "Rice",
      "Beans",
      "Garri",
      "Pepper",
      "Groundnuts"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer carry home in a reusable bag?",
    [
      "Vegetables",
      "Tomatoes",
      "Onions",
      "Pepper",
      "Fruit"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer buy in bulk to save money?",
    [
      "Rice",
      "Beans",
      "Garri",
      "Cooking oil",
      "Detergent"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer compare at several stalls?",
    [
      "Tomatoes",
      "Pepper",
      "Onions",
      "Rice",
      "Cooking oil"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer forget on the shopping list?",
    [
      "Tomatoes",
      "Pepper",
      "Onions",
      "Salt",
      "Seasoning cubes"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer ask the seller to add as a bonus?",
    [
      "Pepper",
      "Tomatoes",
      "Onions",
      "Vegetables",
      "Fruit"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer check for freshness?",
    [
      "Fresh fish",
      "Meat",
      "Tomatoes",
      "Leafy vegetables",
      "Eggs"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer buy most often at month-end?",
    [
      "Rice",
      "Beans",
      "Cooking oil",
      "Garri",
      "Noodles"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer purchase for a new home?",
    [
      "Broom and mop",
      "Cooking pots",
      "Plates and cutlery",
      "Buckets",
      "Bedding"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer look for during the rainy season?",
    [
      "Umbrella",
      "Raincoat",
      "Waterproof footwear",
      "Plastic sheets",
      "Rain boots"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer need to replace after it spoils?",
    [
      "Fresh fish",
      "Meat",
      "Leafy vegetables",
      "Tomatoes",
      "Milk"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer ask a trader to reduce in price?",
    [
      "Tomatoes",
      "Pepper",
      "Onions",
      "Rice",
      "Beans"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer buy for a child's school lunch?",
    [
      "Bread",
      "Eggs",
      "Sardines",
      "Peanut butter",
      "Fruit"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer choose from a roadside stall?",
    [
      "Fresh fruit",
      "Roasted corn",
      "Groundnuts",
      "Boli",
      "Snacks"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer check before leaving the shop?",
    [
      "Correct change",
      "Shopping list",
      "Receipt",
      "Purchased items",
      "Mobile phone"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer buy when unexpected visitors arrive?",
    [
      "Rice",
      "Drinks",
      "Meat or chicken",
      "Tomatoes and pepper",
      "Snacks"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer purchase for a weekend cookout?",
    [
      "Meat",
      "Fish",
      "Chicken",
      "Tomatoes",
      "Onions"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer look for in a provision store?",
    [
      "Rice",
      "Beans",
      "Noodles",
      "Milk",
      "Canned tomatoes"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer buy from a neighbourhood pharmacy?",
    [
      "Pain reliever",
      "Antiseptic",
      "Plasters",
      "Cough medicine",
      "Thermometer"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer ask for by weight?",
    [
      "Rice",
      "Beans",
      "Meat",
      "Fish",
      "Tomatoes"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer carry in a shopping basket?",
    [
      "Vegetables",
      "Fruit",
      "Bread",
      "Eggs",
      "Packaged groceries"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer return because it is damaged?",
    [
      "Cracked eggs",
      "Damaged packaging",
      "Spoiled food",
      "Leaking containers",
      "Torn bags"
    ]
  ],
  [
    "Markets and shopping",
    "When shopping at a Nigerian market, what might a buyer buy as a last-minute gift?",
    [
      "Perfume",
      "Gift hamper",
      "Clothing",
      "Flowers",
      "Chocolate"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student pack the night before class?",
    [
      "Textbooks",
      "Notebooks",
      "Pens and pencils",
      "School uniform",
      "Lunch box"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student borrow from a classmate?",
    [
      "Pen",
      "Calculator",
      "Ruler",
      "Textbook",
      "Class notes"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student forget on examination day?",
    [
      "Pen or pencil",
      "Calculator",
      "Examination slip or ID",
      "Writing materials",
      "Water bottle"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student do when a lesson is difficult?",
    [
      "Ask the teacher for help",
      "Read the textbook again",
      "Ask a classmate",
      "Search for an explanation",
      "Attend extra lessons"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student use to prepare for a test?",
    [
      "Past questions",
      "Textbook",
      "Class notes",
      "Study timetable",
      "Practice exercises"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student buy at the start of a term?",
    [
      "Notebooks",
      "Textbooks",
      "School uniform",
      "School shoes",
      "Stationery"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student ask a teacher to explain?",
    [
      "A difficult topic",
      "An assignment instruction",
      "A worked example",
      "Exam topics",
      "A confusing term"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student do during a long break?",
    [
      "Eat lunch",
      "Play with friends",
      "Rest or nap",
      "Visit the library",
      "Play sports"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student carry to a group project?",
    [
      "Laptop",
      "Project materials",
      "Notebook",
      "Pens and markers",
      "USB drive"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student use when studying at night?",
    [
      "Desk lamp",
      "Textbook",
      "Notebook",
      "Reading glasses",
      "Quiet study space"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student do after receiving a poor grade?",
    [
      "Review mistakes",
      "Ask the teacher for feedback",
      "Study harder",
      "Attend extra lessons",
      "Discuss with classmates"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student need for a science practical?",
    [
      "Lab coat",
      "Safety goggles",
      "Calculator",
      "Practical notebook",
      "Science equipment"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student look for in a school library?",
    [
      "Textbooks",
      "Reference books",
      "Past examination papers",
      "Quiet study space",
      "Research journals"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student do when a lecturer is late?",
    [
      "Read ahead",
      "Revise notes",
      "Ask classmates for updates",
      "Wait for the lecturer",
      "Work on an assignment"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student use to remember an assignment?",
    [
      "Diary or planner",
      "Phone calendar",
      "Sticky notes",
      "Assignment notebook",
      "Reminder app"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student take to a school sports day?",
    [
      "Sportswear",
      "Trainers",
      "Water bottle",
      "Cap",
      "Towel"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student do when group members disagree?",
    [
      "Discuss each person's idea",
      "Divide the tasks",
      "Vote on a decision",
      "Ask the teacher to mediate",
      "Set clear roles"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student ask a parent to pay for?",
    [
      "School fees",
      "Textbooks",
      "Uniform",
      "Transport fare",
      "Lesson or exam fees"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student keep in a locker?",
    [
      "Books",
      "Stationery",
      "Personal items",
      "Sports kit",
      "Lunch box"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student use to make a presentation?",
    [
      "Laptop",
      "Projector",
      "Presentation slides",
      "Flash drive",
      "Pointer"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student do before submitting coursework?",
    [
      "Proofread the work",
      "Check formatting",
      "Confirm citations",
      "Review instructions",
      "Save a backup copy"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student need for online classes?",
    [
      "Laptop",
      "Reliable internet data",
      "Headphones",
      "Charger",
      "Quiet workspace"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student take when going on a school trip?",
    [
      "Water bottle",
      "Snacks",
      "Change of clothes",
      "Permission slip",
      "First-aid supplies"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student do after finishing an exam early?",
    [
      "Submit the paper",
      "Review answers",
      "Wait quietly",
      "Check unanswered questions",
      "Leave when permitted"
    ]
  ],
  [
    "School and learning",
    "At school or while studying, what might a student use to improve handwriting?",
    [
      "Write slowly and neatly",
      "Practise letter formation",
      "Use lined paper",
      "Improve pencil grip",
      "Copy model handwriting"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee do first after arriving?",
    [
      "Check emails and messages",
      "Review the day's schedule",
      "Make a cup of tea or coffee",
      "Greet colleagues",
      "Turn on the computer"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee keep on their desk?",
    [
      "Laptop",
      "Notebook and pen",
      "Phone",
      "Water bottle",
      "Desk organiser"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee ask a colleague to help with?",
    [
      "Review a document",
      "Prepare a presentation",
      "Solve a technical issue",
      "Cover a task",
      "Give feedback"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee need before a meeting?",
    [
      "Meeting agenda",
      "Previous meeting notes",
      "Presentation slides",
      "Laptop and charger",
      "Relevant reports"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee do when a deadline is close?",
    [
      "Prioritise urgent tasks",
      "Work extra hours",
      "Ask for support",
      "Update the team",
      "Break the task into steps"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee use to organise daily tasks?",
    [
      "Calendar",
      "Task management app",
      "To-do list",
      "Project board",
      "Notebook or planner"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee forget before a presentation?",
    [
      "Presentation slides",
      "Laptop charger",
      "Meeting notes",
      "Printed handouts",
      "Adapter or cable"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee bring for lunch?",
    [
      "Rice and stew",
      "Sandwich",
      "Salad",
      "Leftovers from home",
      "Fruit and yoghurt"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee do during a short break?",
    [
      "Stretch or take a walk",
      "Get a drink",
      "Chat with colleagues",
      "Check personal messages",
      "Have a snack"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee ask a manager to approve?",
    [
      "Leave approval",
      "Expense claim",
      "Budget",
      "Project plan",
      "Purchase request"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee use for a video call?",
    [
      "Laptop with webcam",
      "Headset",
      "Stable internet connection",
      "Video meeting app",
      "Quiet room"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee do when the internet goes down?",
    [
      "Use mobile hotspot",
      "Restart the router",
      "Contact IT support",
      "Switch to a backup connection",
      "Inform the team"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee wear for an important interview?",
    [
      "Smart formal outfit",
      "Well-ironed shirt",
      "Suit or blazer",
      "Polished shoes",
      "Neat grooming"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee keep in a work drawer?",
    [
      "Stationery",
      "Chargers and cables",
      "Personal documents",
      "Snacks",
      "Spare office supplies"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee do when a customer is upset?",
    [
      "Listen without interrupting",
      "Apologise for the problem",
      "Explain the solution",
      "Escalate when necessary",
      "Follow up after resolving it"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee need when working remotely?",
    [
      "Laptop",
      "Reliable internet",
      "Headset",
      "Desk and chair",
      "Power backup"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee use to track a project?",
    [
      "Project management software",
      "Timeline or Gantt chart",
      "Task tracker",
      "Progress report",
      "Shared spreadsheet"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee do after completing a major task?",
    [
      "Inform the team",
      "Document the result",
      "Update the project tracker",
      "Take a short break",
      "Thank contributors"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee ask IT support to fix?",
    [
      "Computer or laptop",
      "Printer",
      "Email access",
      "Network connection",
      "Software installation"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee carry when visiting a client?",
    [
      "Laptop",
      "Business cards",
      "Product samples",
      "Client presentation",
      "Notebook"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee do when two meetings overlap?",
    [
      "Reschedule one meeting",
      "Ask which meeting is urgent",
      "Join one remotely",
      "Delegate attendance",
      "Inform both organisers"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee use to share a document?",
    [
      "Email attachment",
      "Cloud storage link",
      "Shared drive",
      "Collaboration platform",
      "USB drive"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee check before leaving the office?",
    [
      "Lock the computer",
      "Save and close files",
      "Clear the desk",
      "Switch off equipment",
      "Check tomorrow's schedule"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee bring to a team celebration?",
    [
      "Cake",
      "Snacks",
      "Drinks",
      "A card or gift",
      "Decorations"
    ]
  ],
  [
    "Work and office",
    "In a typical workplace, what might an employee do when work becomes overwhelming?",
    [
      "Prioritise the workload",
      "Ask for help",
      "Take a short break",
      "Discuss deadlines with a manager",
      "Break work into smaller tasks"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family repair before guests arrive?",
    [
      "Leaking tap",
      "Faulty light bulb",
      "Broken door handle",
      "Blocked drain",
      "Damaged window"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family run out of unexpectedly?",
    [
      "Cooking gas",
      "Drinking water",
      "Toilet paper",
      "Bread",
      "Laundry detergent"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family keep near the front door?",
    [
      "House keys",
      "Shoes",
      "Umbrella",
      "Hand sanitiser",
      "Shopping bags"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family clean every weekend?",
    [
      "Floors",
      "Bathroom",
      "Kitchen",
      "Windows",
      "Furniture"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family buy when moving house?",
    [
      "Mattress",
      "Cooking pots",
      "Curtains",
      "Buckets",
      "Broom and mop"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family argue about sharing?",
    [
      "Television remote",
      "Bathroom time",
      "Household chores",
      "Food",
      "Shared bedroom space"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family store in a kitchen cupboard?",
    [
      "Plates and cups",
      "Cooking pots",
      "Food containers",
      "Dry goods",
      "Cleaning supplies"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family look for when the lights go out?",
    [
      "Torch",
      "Rechargeable lamp",
      "Phone flashlight",
      "Candles",
      "Power bank"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family use to keep a room cool?",
    [
      "Ceiling fan",
      "Standing fan",
      "Air conditioner",
      "Open windows",
      "Cold water"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family replace when it stops working?",
    [
      "Refrigerator",
      "Washing machine",
      "Television",
      "Fan",
      "Water pump"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family do before going on holiday?",
    [
      "Lock doors and windows",
      "Unplug appliances",
      "Arrange someone to watch the house",
      "Dispose of rubbish",
      "Secure valuables"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family keep beside the television?",
    [
      "Television remote",
      "Set-top box remote",
      "Speaker",
      "Game controller",
      "TV guide"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family need during a plumbing problem?",
    [
      "Plumber",
      "Pipe wrench",
      "Bucket",
      "Plumbing tape",
      "Replacement tap"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family use to organise clothes?",
    [
      "Wardrobe",
      "Hangers",
      "Chest of drawers",
      "Clothes rack",
      "Laundry basket"
    ],
    ["Garment bag", "Storage box", "Suitcase", "Wardrobe organiser"]
  ],
  [
    "Home and household",
    "Around the home, what might a family forget to switch off?",
    [
      "Lights",
      "Fan or air conditioner",
      "Iron",
      "Television",
      "Kitchen appliances"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family keep for unexpected visitors?",
    [
      "Extra bedding",
      "Towels",
      "Toiletries",
      "Drinking water",
      "Snacks"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family use to clean a tiled floor?",
    [
      "Broom",
      "Mop",
      "Floor cleaner",
      "Bucket",
      "Scrubbing brush"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family move when rearranging furniture?",
    [
      "Sofa",
      "Dining table",
      "Bed",
      "Television stand",
      "Bookshelf"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family check before locking up?",
    [
      "House keys",
      "Padlock",
      "Windows",
      "Gas cooker",
      "Electrical appliances"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family buy during a home makeover?",
    [
      "Curtains",
      "Rugs",
      "Wall paint",
      "Cushions",
      "Light fixtures"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family use to store drinking water?",
    [
      "Water tank",
      "Water dispenser",
      "Covered buckets",
      "Water bottles",
      "Jerry cans"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family keep in a bedside drawer?",
    [
      "Medication",
      "Phone charger",
      "Glasses",
      "Watch",
      "Important documents"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family repair instead of replacing?",
    [
      "Repair a chair",
      "Fix a loose handle",
      "Mend clothing",
      "Repair a fan",
      "Patch a leaking pipe"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family do when a tap starts leaking?",
    [
      "Turn off the water supply",
      "Call a plumber",
      "Place a bucket underneath",
      "Tighten the tap",
      "Check the pipe connection"
    ]
  ],
  [
    "Home and household",
    "Around the home, what might a family use to make a room smell fresh?",
    [
      "Air freshener",
      "Scented candles",
      "Fresh flowers",
      "Room diffuser",
      "Open windows"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household switch on during a blackout?",
    [
      "Rechargeable lamp",
      "Torch",
      "Phone flashlight",
      "Candles",
      "Emergency light"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household charge before power goes off?",
    [
      "Phone",
      "Power bank",
      "Laptop",
      "Rechargeable fan",
      "Emergency lamp"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household do when the water stops running?",
    [
      "Fetch water from a storage tank",
      "Buy water from a vendor",
      "Use stored water",
      "Call the water supplier",
      "Ask a neighbour for water"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household use to keep food cold?",
    [
      "Generator",
      "Inverter and battery",
      "Ice packs or cooler",
      "Solar power system",
      "Move food to a working freezer"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household check before starting a generator?",
    [
      "Fuel level",
      "Oil level",
      "Generator load",
      "Exhaust area",
      "Generator condition"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household buy to provide backup power?",
    [
      "Generator",
      "Inverter",
      "Solar power system",
      "Rechargeable power station",
      "Backup battery"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household do when fuel is running low?",
    [
      "Reduce generator use",
      "Buy fuel",
      "Share transport or power costs",
      "Switch off nonessential appliances",
      "Use an alternative power source"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household use to light a dark room?",
    [
      "Rechargeable lantern",
      "Torch",
      "Candles",
      "Phone flashlight",
      "Emergency lamp"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household complain about on a hot evening?",
    [
      "Heat",
      "No electricity",
      "No running water",
      "Noise from generators",
      "High electricity costs"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household store for an unexpected outage?",
    [
      "Drinking water",
      "Fuel",
      "Phone charge",
      "Battery-powered lights",
      "Basic food supplies"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household switch off to save electricity?",
    [
      "Air conditioner",
      "Water heater",
      "Iron",
      "Unused lights",
      "Television"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household do when the prepaid meter beeps?",
    [
      "Buy electricity units",
      "Check the meter balance",
      "Load a prepaid token",
      "Reduce power usage",
      "Contact the electricity provider"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household use when the fan stops working?",
    [
      "Rechargeable fan",
      "Hand fan",
      "Open windows",
      "Move to a cooler room",
      "Use an alternative power source"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household ask a neighbour to borrow?",
    [
      "Extension cable",
      "Phone charger",
      "Bucket of water",
      "Torch",
      "Power bank"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household need to repair after a surge?",
    [
      "Television",
      "Refrigerator",
      "Computer",
      "Router",
      "Other sensitive electronics"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household do when the generator is noisy?",
    [
      "Switch it off",
      "Move it farther from neighbours",
      "Repair the exhaust",
      "Use it only when needed",
      "Inform the neighbours"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household use to pump water upstairs?",
    [
      "Water pump",
      "Generator",
      "Inverter",
      "Water tank",
      "Plumbing fittings"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household check when the bill seems high?",
    [
      "Meter reading",
      "Appliance usage",
      "Faulty wiring",
      "Tariff or billing rate",
      "Estimated bill details"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household keep ready for a long outage?",
    [
      "Drinking water",
      "Fuel",
      "Rechargeable lights",
      "Charged power banks",
      "Non-perishable food"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household do to protect electronics?",
    [
      "Voltage protector",
      "Surge protector",
      "Unplug devices",
      "Inverter with protection",
      "Proper earthing"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household buy when moving into a new flat?",
    [
      "Generator",
      "Inverter and batteries",
      "Rechargeable lamps",
      "Water storage tank",
      "Extension cables"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household use to conserve water?",
    [
      "Fix leaking taps",
      "Use a bucket instead of a running hose",
      "Reuse suitable water",
      "Install low-flow fittings",
      "Turn taps off promptly"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household do when a pipe bursts?",
    [
      "Turn off the main water valve",
      "Call a plumber",
      "Move valuables away",
      "Use buckets to contain water",
      "Notify building management"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household look for during a heatwave?",
    [
      "Rechargeable fan",
      "Cold drinking water",
      "Light clothing",
      "Shade or curtains",
      "Air conditioner"
    ]
  ],
  [
    "Power and utilities",
    "When electricity or water supply is unreliable, what might a household use to power a small appliance?",
    [
      "Inverter",
      "Solar power system",
      "Generator",
      "Power bank",
      "Rechargeable battery"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone do immediately after buying it?",
    [
      "Transfer contacts",
      "Install essential apps",
      "Set a screen lock",
      "Connect to Wi-Fi",
      "Charge the battery"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone check before leaving home?",
    [
      "Battery level",
      "Mobile data balance",
      "Wallet and keys",
      "Weather forecast",
      "Route or map"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone install before travelling?",
    [
      "Maps app",
      "Translation app",
      "Ride-hailing app",
      "Travel booking app",
      "Offline entertainment"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone do when the screen freezes?",
    [
      "Restart the phone",
      "Close and reopen the app",
      "Force restart the device",
      "Update the software",
      "Visit a repair technician"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone use to protect personal information?",
    [
      "Strong screen lock",
      "Two-factor authentication",
      "Privacy settings",
      "App permissions",
      "Secure password manager"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone forget to back up?",
    [
      "Photos and videos",
      "Contacts",
      "Documents",
      "WhatsApp chats",
      "Important app data"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone buy after breaking a charger?",
    [
      "Replacement charging cable",
      "Compatible charger",
      "Power bank",
      "Charging port repair",
      "Wireless charger"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone do when storage is full?",
    [
      "Delete unused apps",
      "Remove duplicate photos",
      "Clear app cache",
      "Move files to cloud storage",
      "Add a memory card if supported"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone use to share a large file?",
    [
      "Cloud storage link",
      "Email attachment",
      "Bluetooth or nearby sharing",
      "File-transfer app",
      "USB cable"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone check before joining a video call?",
    [
      "Internet connection",
      "Camera and microphone",
      "Battery level",
      "Headphones",
      "Quiet location"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone do when mobile data finishes?",
    [
      "Buy a data bundle",
      "Connect to Wi-Fi",
      "Use a hotspot",
      "Reduce background data",
      "Wait for the next renewal"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone change after losing a phone?",
    [
      "Block the SIM card",
      "Change account passwords",
      "Use phone tracking",
      "Contact the network provider",
      "Report the loss"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone use to pay without cash?",
    [
      "Mobile banking app",
      "USSD banking",
      "Contactless payment",
      "QR code payment",
      "Mobile wallet"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone do when an app keeps crashing?",
    [
      "Update the app",
      "Clear its cache",
      "Restart the phone",
      "Reinstall the app",
      "Check for compatibility issues"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone look for in a new phone?",
    [
      "Battery life",
      "Camera quality",
      "Storage capacity",
      "Price",
      "Network compatibility"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone use to take better pictures?",
    [
      "Clean the camera lens",
      "Use natural lighting",
      "Steady the phone",
      "Adjust focus",
      "Use portrait or night mode"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone do when the battery overheats?",
    [
      "Stop charging temporarily",
      "Close demanding apps",
      "Move it away from heat",
      "Remove the case",
      "Have the battery checked"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone turn off during an important meeting?",
    [
      "Turn on silent mode",
      "Mute notifications",
      "Enable Do Not Disturb",
      "Lower the volume",
      "Put the phone away"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone check before selling an old device?",
    [
      "Back up personal files",
      "Sign out of accounts",
      "Factory reset the device",
      "Remove the SIM and memory card",
      "Check for physical damage"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone use to find a lost phone?",
    [
      "Use Find My Device",
      "Call the phone",
      "Check its last known location",
      "Lock it remotely",
      "Contact the network provider"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone do when the network is slow?",
    [
      "Switch to another network",
      "Move to an area with better signal",
      "Restart mobile data",
      "Enable airplane mode briefly",
      "Use Wi-Fi"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone need for wireless listening?",
    [
      "Bluetooth earphones",
      "Wireless headphones",
      "Bluetooth speaker",
      "Wired earphones",
      "Audio adapter"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone use to scan a document?",
    [
      "Scan with the phone camera",
      "Use a document scanner app",
      "Save as PDF",
      "Crop the document",
      "Share by email"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone do before updating the operating system?",
    [
      "Back up important data",
      "Charge the battery",
      "Connect to Wi-Fi",
      "Check available storage",
      "Read the update notes"
    ]
  ],
  [
    "Phones and technology",
    "When using a smartphone, what might someone check before clicking an unknown link?",
    [
      "Check the sender",
      "Inspect the web address",
      "Avoid entering passwords",
      "Verify with the organisation",
      "Delete or report the message"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest do as soon as the music starts?",
    [
      "Join the dance floor",
      "Sing along",
      "Record a video",
      "Clap and cheer",
      "Find friends"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest look for before sitting down?",
    [
      "Find their assigned seat",
      "Look for the food table",
      "Greet the host",
      "Check the programme",
      "Find the dance floor"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest take home after the event?",
    [
      "Souvenir or party favour",
      "Small chops pack",
      "Thank-you gift",
      "Leftover cake",
      "Photographs"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest wear to stand out?",
    [
      "Aso-ebi outfit",
      "Traditional attire",
      "Smart dress",
      "Matching accessories",
      "Fresh haircut or hairstyle"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest ask the DJ to play?",
    [
      "Afrobeats hit",
      "Old-school party song",
      "Gospel song",
      "Highlife",
      "The celebrant's favourite song"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest do when the food is served?",
    [
      "Join the food queue",
      "Take a plate",
      "Serve children first",
      "Find a seat",
      "Take food home"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest bring for the celebrant?",
    [
      "Gift",
      "Money in an envelope",
      "Flowers",
      "Personalised item",
      "Greeting card"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest see on the decoration table?",
    [
      "Balloons",
      "Flowers",
      "Backdrop",
      "Table centrepieces",
      "Banners"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest use to take memorable pictures?",
    [
      "Smartphone",
      "Digital camera",
      "Ring light",
      "Selfie stick",
      "Tripod"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest do when the MC calls for a game?",
    [
      "Join the game",
      "Volunteer to participate",
      "Cheer for contestants",
      "Laugh with the crowd",
      "Ask for the rules"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest look for at a children's party?",
    [
      "Bouncy castle",
      "Party games",
      "Cartoon character",
      "Face painting",
      "Birthday cake"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest buy on the way to the venue?",
    [
      "Gift",
      "Drinks",
      "Flowers",
      "Snacks",
      "A greeting card"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest do when the cake is brought out?",
    [
      "Sing along",
      "Take photographs",
      "Clap and cheer",
      "Join the celebrant",
      "Record the moment"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest expect from the event host?",
    [
      "Good food",
      "Music and entertainment",
      "A welcoming atmosphere",
      "Well-organised programme",
      "Comfortable seating"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest wear to a themed party?",
    [
      "Costume",
      "Themed accessories",
      "Matching colours",
      "Creative makeup",
      "Special shoes"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest do when the dance floor opens?",
    [
      "Dance",
      "Invite friends to join",
      "Record a dance video",
      "Cheer for others",
      "Request a song"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest take when leaving the venue?",
    [
      "Souvenir",
      "Gift bag",
      "Personal belongings",
      "Photographs",
      "Leftover food pack"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest hear during a traditional celebration?",
    [
      "Drumming",
      "Traditional songs",
      "Cultural dance",
      "Praise singing",
      "Live band music"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest look for at a graduation party?",
    [
      "Graduation cake",
      "Photo backdrop",
      "Graduation gown",
      "Gift table",
      "Decorated venue"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest give as a thank-you gift?",
    [
      "Flowers",
      "Gift card",
      "Personalised keepsake",
      "Book",
      "Gift hamper"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest do when the celebrant arrives late?",
    [
      "Welcome the celebrant",
      "Continue the programme",
      "Make an announcement",
      "Keep guests entertained",
      "Take photographs"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest use to decorate the venue?",
    [
      "Balloons",
      "Flowers",
      "Fabric draping",
      "Fairy lights",
      "Photo backdrop"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest ask the caterer to serve?",
    [
      "Jollof rice",
      "Fried rice",
      "Small chops",
      "Grilled chicken",
      "Pepper soup"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest do during a surprise party?",
    [
      "Keep the surprise secret",
      "Hide until the celebrant arrives",
      "Shout surprise",
      "Record the reaction",
      "Present the cake"
    ]
  ],
  [
    "Parties and celebrations",
    "At a lively celebration, what might a guest remember most after the event?",
    [
      "Good music",
      "Food",
      "Time with friends",
      "Photos and videos",
      "The celebrant's speech"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple argue about while planning?",
    [
      "Wedding budget",
      "Guest list",
      "Choice of venue",
      "Family expectations",
      "Wedding date"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple need to book months ahead?",
    [
      "Wedding venue",
      "Photographer",
      "Caterer",
      "Wedding planner",
      "Makeup artist"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple ask their friends to help with?",
    [
      "Choose outfits",
      "Plan the bridal shower",
      "Arrange transport",
      "Help with invitations",
      "Coordinate the programme"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple spend a large part of the budget on?",
    [
      "Venue and catering",
      "Wedding outfits",
      "Photography and video",
      "Decorations",
      "Music and entertainment"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple forget on the wedding morning?",
    [
      "Wedding rings",
      "Marriage documents",
      "Wedding shoes",
      "Bouquet",
      "Emergency sewing kit"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple choose together?",
    [
      "Wedding date",
      "Venue",
      "Wedding colours",
      "Guest list",
      "Honeymoon destination"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple give guests as a keepsake?",
    [
      "Personalised souvenir",
      "Small gift",
      "Thank-you card",
      "Photo keepsake",
      "Mini gift"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple do during the reception?",
    [
      "Have the first dance",
      "Cut the cake",
      "Greet guests",
      "Give speeches",
      "Dance with family"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple need for a traditional ceremony?",
    [
      "Traditional attire",
      "Bride price items",
      "Ceremonial gifts",
      "Traditional drinks",
      "Family representatives"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple ask the photographer to capture?",
    [
      "Couple's portraits",
      "Family photographs",
      "Wedding party",
      "Exchange of rings",
      "First dance"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple wear for the engagement?",
    [
      "Traditional engagement attire",
      "Aso-ebi",
      "Formal outfits",
      "Matching accessories",
      "Traditional headwear"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple organise for guests travelling in?",
    [
      "Hotel accommodation",
      "Airport or station pickup",
      "Shuttle transport",
      "Guest itinerary",
      "Welcome refreshments"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple do after exchanging vows?",
    [
      "Exchange rings",
      "Sign the marriage register",
      "Share a first kiss",
      "Take photographs",
      "Walk back down the aisle"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple discuss with both families?",
    [
      "Guest list and invitations",
      "Traditional requirements",
      "Wedding budget",
      "Ceremony arrangements",
      "Family contributions"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple include in the programme?",
    [
      "Order of events",
      "Wedding party introductions",
      "Speeches",
      "First dance",
      "Cake cutting"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple need to confirm with the venue?",
    [
      "Seating capacity",
      "Catering arrangements",
      "Decor and layout",
      "Sound system",
      "Rain or backup arrangements"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple ask the bridal party to carry?",
    [
      "Bouquet",
      "Wedding rings",
      "Ceremony programme",
      "Confetti or petals",
      "Small accessories"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple choose for the first dance?",
    [
      "Romantic song",
      "Favourite shared song",
      "Live band performance",
      "DJ-selected song",
      "Traditional song"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple do when it starts raining outdoors?",
    [
      "Move the ceremony indoors",
      "Arrange a tent or canopy",
      "Protect sound equipment",
      "Provide umbrellas",
      "Update guests"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple prepare for guests with children?",
    [
      "Children's activity area",
      "Child-friendly meals",
      "High chairs",
      "Babysitter or childcare",
      "Small gift packs"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple buy at the last minute?",
    [
      "Extra wedding shoes",
      "Makeup supplies",
      "Safety pins and sewing kit",
      "Last-minute accessories",
      "Guest refreshments"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple keep as a wedding memory?",
    [
      "Wedding photographs",
      "Video recording",
      "Wedding album",
      "Guest messages",
      "Keepsakes and souvenirs"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple ask the MC to announce?",
    [
      "Announce the couple's entrance",
      "Introduce the wedding party",
      "Announce the cake cutting",
      "Invite guests to the dance floor",
      "Call guests for photographs"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple arrange before the reception begins?",
    [
      "Arrange seating",
      "Test sound and microphones",
      "Set up decorations",
      "Prepare the food service",
      "Confirm the programme"
    ]
  ],
  [
    "Weddings and relationships",
    "At a wedding or during wedding planning, what might a couple do after the celebration ends?",
    [
      "Thank the guests",
      "Collect gifts and cards",
      "Arrange transport home",
      "Preserve the wedding outfits",
      "Share photographs with family"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller check before booking a hotel?",
    [
      "Room rate",
      "Guest reviews",
      "Location",
      "Available amenities",
      "Cancellation policy"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller pack in hand luggage?",
    [
      "Passport and travel documents",
      "Phone and charger",
      "Medication",
      "Wallet and money",
      "Change of clothes"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller do when a flight is delayed?",
    [
      "Contact the airline",
      "Check the updated departure time",
      "Ask about rebooking",
      "Arrange refreshments",
      "Notify pickup or hotel"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller buy as a souvenir?",
    [
      "Local crafts",
      "Traditional clothing",
      "Souvenirs",
      "Artwork",
      "Local snacks"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller ask a local guide about?",
    [
      "Local history",
      "Cultural customs",
      "Best places to visit",
      "Local food",
      "Transport routes"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller need to cross a border?",
    [
      "Valid passport",
      "Visa or entry permit",
      "Travel ticket",
      "Required health documents",
      "Proof of accommodation"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller look for at a tourist attraction?",
    [
      "Opening hours",
      "Entry fee",
      "Guided tours",
      "Facilities",
      "Accessibility"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller do to avoid missing a flight?",
    [
      "Arrive early",
      "Check in online",
      "Prepare travel documents",
      "Arrange transport to the airport",
      "Monitor flight updates"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller carry on a long journey?",
    [
      "Water and snacks",
      "Travel pillow",
      "Phone and charger",
      "Entertainment",
      "Light jacket"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller check before renting a car?",
    [
      "Valid driving licence",
      "Insurance coverage",
      "Rental terms",
      "Vehicle condition",
      "Fuel policy"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller do when luggage goes missing?",
    [
      "Report it to the airline",
      "File a lost-luggage claim",
      "Show the baggage tag",
      "Contact airport staff",
      "Arrange delivery if found"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller book before arriving?",
    [
      "Hotel accommodation",
      "Airport transfer",
      "Tours or activities",
      "Restaurant reservation",
      "Car rental"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller use to navigate a new city?",
    [
      "Map or navigation app",
      "Local transport map",
      "GPS",
      "Tour guide",
      "Ask local residents"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller need for a beach holiday?",
    [
      "Swimsuit",
      "Sunscreen",
      "Beach towel",
      "Sunglasses",
      "Sandals"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller do when the weather changes?",
    [
      "Pack suitable clothing",
      "Carry rain protection",
      "Change outdoor plans",
      "Check weather updates",
      "Protect luggage and electronics"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller look for at a national park?",
    [
      "Wildlife",
      "Walking trails",
      "Guided safari",
      "Scenic viewpoints",
      "Visitor information"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller ask hotel staff to provide?",
    [
      "Extra towels",
      "Room service",
      "A travel adapter",
      "Laundry service",
      "Late checkout"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller keep safe while sightseeing?",
    [
      "Passport and wallet",
      "Phone",
      "Camera",
      "Travel documents",
      "Small valuables"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller do when travelling with children?",
    [
      "Snacks and drinks",
      "Entertainment",
      "Spare clothes",
      "Child safety seat",
      "Travel games"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller buy before boarding a train?",
    [
      "Train ticket",
      "Snacks",
      "Water",
      "Travel pillow",
      "Newspaper or book"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller check before leaving the hotel?",
    [
      "Room key",
      "Passport and valuables",
      "Belongings",
      "Checkout time",
      "Transport booking"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller use to remember the trip?",
    [
      "Photographs",
      "Travel journal",
      "Souvenirs",
      "Postcards",
      "Videos"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller do when a passport expires?",
    [
      "Renew the passport",
      "Contact the embassy or passport office",
      "Check renewal requirements",
      "Reschedule travel",
      "Apply for an emergency document"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller look for at a busy airport?",
    [
      "Departure gate",
      "Flight information screens",
      "Check-in counter",
      "Security checkpoint",
      "Airport lounge"
    ]
  ],
  [
    "Travel and tourism",
    "Before or during a trip, what might a traveller need when travelling on a budget?",
    [
      "Compare transport options",
      "Book affordable accommodation",
      "Plan free activities",
      "Set a daily spending limit",
      "Travel off-peak"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone carry when dark clouds gather?",
    [
      "Umbrella",
      "Raincoat",
      "Waterproof bag",
      "Rain boots",
      "Plastic cover"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone do during a very hot afternoon?",
    [
      "Find shade",
      "Drink water",
      "Wear light clothing",
      "Use a fan",
      "Avoid strenuous activity"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone wear on a cold morning?",
    [
      "Sweater",
      "Jacket",
      "Long trousers",
      "Closed shoes",
      "Scarf"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone protect during heavy rain?",
    [
      "Phone and electronics",
      "Important documents",
      "Clothes and shoes",
      "Vehicle",
      "Outdoor equipment"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone do when the harmattan begins?",
    [
      "Moisturise skin",
      "Wear warm clothing",
      "Protect against dust",
      "Drink water",
      "Use lip balm"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone buy before the rainy season?",
    [
      "Umbrella",
      "Raincoat",
      "Rain boots",
      "Waterproof footwear",
      "Drainage tools"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone use to stay cool outdoors?",
    [
      "Hand fan",
      "Portable fan",
      "Umbrella for shade",
      "Water bottle",
      "Hat or cap"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone check before planning a picnic?",
    [
      "Weather forecast",
      "Chance of rain",
      "Temperature",
      "Wind conditions",
      "Ground conditions"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone do when strong winds begin?",
    [
      "Go indoors",
      "Secure doors and windows",
      "Move loose objects",
      "Stay away from trees",
      "Check weather alerts"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone keep ready for a flood warning?",
    [
      "Drinking water",
      "Emergency food",
      "Torch",
      "First-aid kit",
      "Important documents"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone wear during a dusty afternoon?",
    [
      "Face mask",
      "Scarf",
      "Sunglasses",
      "Hat or cap",
      "Long-sleeved clothing"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone use when the sun is too bright?",
    [
      "Sunglasses",
      "Hat or cap",
      "Sunscreen",
      "Umbrella",
      "Shade"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone do when the temperature drops?",
    [
      "Wear warmer clothes",
      "Use a blanket",
      "Drink a warm beverage",
      "Close windows",
      "Turn on a heater"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone move indoors during a storm?",
    [
      "Outdoor furniture",
      "Potted plants",
      "Clothes on the line",
      "Electronics",
      "Loose decorations"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone prepare before a long dry spell?",
    [
      "Store drinking water",
      "Prepare water containers",
      "Plan water use",
      "Protect crops or plants",
      "Check water supply"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone use to dry clothes quickly?",
    [
      "Clothesline",
      "Drying rack",
      "Electric dryer",
      "Indoor drying rack",
      "Hangers"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone do when roads become slippery?",
    [
      "Slow down",
      "Avoid flooded roads",
      "Use a safer route",
      "Wear suitable footwear",
      "Wait for conditions to improve"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone keep in a car during rainy months?",
    [
      "Umbrella",
      "Raincoat",
      "Torch",
      "Waterproof footwear",
      "First-aid kit"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone look for during a heatwave?",
    [
      "Shade",
      "Drinking water",
      "Air conditioning",
      "Fan",
      "Light clothing"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone wear to protect against dust?",
    [
      "Face mask",
      "Scarf",
      "Sunglasses",
      "Hat",
      "Protective clothing"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone do when thunder starts?",
    [
      "Go indoors",
      "Stay away from open spaces",
      "Avoid trees",
      "Unplug sensitive electronics",
      "Wait for the storm to pass"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone use to cover outdoor furniture?",
    [
      "Tarpaulin",
      "Waterproof cover",
      "Plastic sheet",
      "Outdoor furniture cover",
      "Secure storage box"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone check before a mountain hike?",
    [
      "Weather forecast",
      "Suitable footwear",
      "Water supply",
      "Route conditions",
      "Emergency supplies"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone do when humidity becomes uncomfortable?",
    [
      "Use a fan",
      "Wear breathable clothing",
      "Drink water",
      "Take a cool shower",
      "Stay in an airy room"
    ]
  ],
  [
    "Weather and seasons",
    "When the weather changes, what might someone pack for a trip during winter?",
    [
      "Warm coat",
      "Thermal layers",
      "Gloves",
      "Scarf",
      "Waterproof boots"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they wear before joining a football match?",
    [
      "Football boots",
      "Jersey",
      "Shorts",
      "Shin guards",
      "Sports socks"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they shout after a goal?",
    [
      "Cheer loudly",
      "Celebrate with teammates",
      "Sing the team song",
      "Wave a flag",
      "Take photographs"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they bring to a training session?",
    [
      "Water bottle",
      "Training shoes",
      "Towel",
      "Gym clothes",
      "Sports bag"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they do when their team loses?",
    [
      "Encourage the team",
      "Analyse what went wrong",
      "Blame poor officiating",
      "Train harder",
      "Support the team next time"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they buy before a major tournament?",
    [
      "Team jersey",
      "Match ticket",
      "Team scarf",
      "Flag",
      "Face paint"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they use to keep score?",
    [
      "Scoreboard",
      "Referee's whistle",
      "Score sheet",
      "Stopwatch",
      "Sports app"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they argue about after a match?",
    [
      "Referee's decision",
      "Offside call",
      "Missed chances",
      "Player performance",
      "Team selection"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they need before going swimming?",
    [
      "Swimsuit",
      "Goggles",
      "Swimming cap",
      "Towel",
      "Waterproof bag"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they do to warm up?",
    [
      "Jogging",
      "Dynamic stretches",
      "Light cardio",
      "Mobility exercises",
      "Practice drills"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they watch on a weekend afternoon?",
    [
      "Football match",
      "Live sports",
      "Highlights",
      "Sports analysis",
      "A major tournament"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they carry to a stadium?",
    [
      "Match ticket",
      "Team scarf",
      "Water bottle",
      "Flag",
      "Phone"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they ask a coach to improve?",
    [
      "Passing",
      "Shooting accuracy",
      "Fitness",
      "Teamwork",
      "Defensive skills"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they do when it starts raining mid-game?",
    [
      "Pause the game",
      "Move to shelter",
      "Cover the equipment",
      "Wait for safe conditions",
      "Resume when the ground is safe"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they use during a long run?",
    [
      "Running shoes",
      "Water bottle",
      "Sports watch",
      "Headphones",
      "Reflective clothing"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they celebrate after winning a trophy?",
    [
      "Trophy",
      "Medal",
      "Team photograph",
      "Celebration party",
      "Victory parade"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they need for a tennis match?",
    [
      "Tennis racket",
      "Tennis balls",
      "Court shoes",
      "Sportswear",
      "Water bottle"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they do during half-time?",
    [
      "Rest and hydrate",
      "Listen to the coach",
      "Discuss tactics",
      "Stretch",
      "Have a snack"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they look for at a basketball court?",
    [
      "Basketball",
      "Hoop and net",
      "Court shoes",
      "Scoreboard",
      "Players"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they use to protect their knees?",
    [
      "Knee pads",
      "Knee braces",
      "Compression sleeves",
      "Proper shoes",
      "Protective sportswear"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they practise before a competition?",
    [
      "Passing drills",
      "Shooting practice",
      "Fitness training",
      "Team tactics",
      "Footwork"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they do when a referee makes a call?",
    [
      "Question the decision",
      "Ask the referee for clarification",
      "Complain to teammates",
      "Accept the call",
      "Review the match later"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they take to a gym class?",
    [
      "Gym clothes",
      "Trainers",
      "Towel",
      "Water bottle",
      "Exercise mat"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they watch during the Olympics?",
    [
      "Athletics",
      "Swimming",
      "Gymnastics",
      "Football",
      "Basketball"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they need for a cycling trip?",
    [
      "Helmet",
      "Bicycle",
      "Water bottle",
      "Reflective gear",
      "Repair kit"
    ]
  ],
  [
    "Sports and recreation",
    "When people gather to play or watch sport, what might they do after finishing a marathon?",
    [
      "Cool down",
      "Stretch",
      "Rehydrate",
      "Take a shower",
      "Rest"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone do when their favourite song plays?",
    [
      "Sing along",
      "Dance",
      "Turn up the volume",
      "Record a video",
      "Share the song"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone buy before a concert?",
    [
      "Concert ticket",
      "Transport booking",
      "Outfit",
      "Accommodation",
      "Meet-and-greet pass"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone look for at a cinema?",
    [
      "Comfortable seats",
      "Good sound system",
      "Snacks",
      "Film schedule",
      "Ticket counter"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone ask a DJ to play?",
    [
      "Afrobeats hit",
      "Old-school classic",
      "Gospel song",
      "Highlife",
      "The celebrant's favourite"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone wear to a music festival?",
    [
      "Comfortable shoes",
      "Festival outfit",
      "Hat or cap",
      "Sunglasses",
      "Light clothing"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone do when a film becomes boring?",
    [
      "Stop watching",
      "Check the time",
      "Skip to another film",
      "Look at the phone",
      "Ask to change the film"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone use to stream a movie?",
    [
      "Streaming service",
      "Smart TV app",
      "Laptop",
      "Phone or tablet",
      "Set-top box"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone talk about after a big premiere?",
    [
      "Storyline",
      "Acting performances",
      "Soundtrack",
      "Visual effects",
      "Reviews"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone bring to a live show?",
    [
      "Ticket",
      "Phone",
      "Water bottle",
      "Light jacket",
      "Small bag"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone do when the sound is too low?",
    [
      "Increase the volume",
      "Check the speaker connection",
      "Adjust the sound settings",
      "Move closer",
      "Ask the technician to fix it"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone follow to discover new music?",
    [
      "Music charts",
      "Curated playlists",
      "Radio",
      "Music blogs",
      "Friends' recommendations"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone buy as a gift for a fan?",
    [
      "Artist merchandise",
      "Concert ticket",
      "Vinyl or CD",
      "Poster",
      "Signed photograph"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone watch during a quiet evening?",
    [
      "A film",
      "Comedy show",
      "Documentary",
      "Series",
      "Music performance"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone do when a concert is sold out?",
    [
      "Buy from an official resale platform",
      "Join a waiting list",
      "Look for another show",
      "Watch the livestream",
      "Choose a different event"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone use to listen privately?",
    [
      "Earphones",
      "Headphones",
      "Bluetooth earbuds",
      "Audio player",
      "Noise-cancelling headset"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone look for in a good comedy?",
    [
      "Good timing",
      "Relatable jokes",
      "Strong performers",
      "Clever writing",
      "Unexpected punchlines"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone do when the power goes off mid-film?",
    [
      "Use a charged device",
      "Switch to mobile data",
      "Continue listening to audio",
      "Wait for power to return",
      "Move to another room"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone ask an actor about?",
    [
      "Their role in the film",
      "How they prepared",
      "Favourite scene",
      "Career journey",
      "Future projects"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone collect from a favourite artist?",
    [
      "T-shirts",
      "Posters",
      "Albums",
      "Signed items",
      "Concert photographs"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone use to record a performance?",
    [
      "Use a phone camera",
      "Use a video camera",
      "Set up a tripod",
      "Check the microphone",
      "Record from a clear position"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone do during a movie trailer?",
    [
      "Watch the preview",
      "Read the film details",
      "Share the trailer",
      "Decide whether to watch",
      "Discuss it with friends"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone look for at a book fair?",
    [
      "Books",
      "Author talks",
      "Book signings",
      "Publishers' stalls",
      "Reading events"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone watch with family on a weekend?",
    [
      "Family film",
      "Comedy",
      "Animation",
      "Documentary",
      "Adventure series"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone do when a series ends?",
    [
      "Discuss the ending",
      "Recommend another series",
      "Rewatch favourite episodes",
      "Read fan theories",
      "Start a new series"
    ]
  ],
  [
    "Music and entertainment",
    "When enjoying music, film or live entertainment, what might someone share after discovering a new song?",
    [
      "Send the song to friends",
      "Add it to a playlist",
      "Post it on social media",
      "Shazam or identify it",
      "Follow the artist"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do to celebrate good news?",
    [
      "Call or send a message",
      "Take them out",
      "Give a thoughtful gift",
      "Organise a small celebration",
      "Post a congratulatory message"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone borrow and forget to return?",
    [
      "Clothes",
      "Books",
      "Money",
      "Phone charger",
      "Favourite food container"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone suggest for a weekend hangout?",
    [
      "Go out for food",
      "Watch a film",
      "Attend an event",
      "Visit a beach or park",
      "Play games together"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do when a friend is upset?",
    [
      "Listen to them",
      "Offer practical help",
      "Give encouragement",
      "Check in later",
      "Spend time with them"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone bring to a house visit?",
    [
      "Food or snacks",
      "Drinks",
      "A small gift",
      "Dessert",
      "A thank-you card"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone talk about during a reunion?",
    [
      "Old memories",
      "School or work stories",
      "Family updates",
      "Career progress",
      "Funny past experiences"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do when plans change suddenly?",
    [
      "Suggest a new time",
      "Choose another venue",
      "Ask the group to vote",
      "Reschedule",
      "Make a backup plan"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone ask a close friend for?",
    [
      "Honest advice",
      "Emotional support",
      "A favour",
      "Help with a decision",
      "A recommendation"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone remember about an old friendship?",
    [
      "Shared experiences",
      "Inside jokes",
      "Old photographs",
      "Important milestones",
      "Time spent together"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do to apologise sincerely?",
    [
      "Admit the mistake",
      "Give a sincere apology",
      "Listen to their feelings",
      "Make amends",
      "Avoid repeating the behaviour"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone organise for a friend's birthday?",
    [
      "Surprise party",
      "Dinner outing",
      "Gift",
      "Picnic",
      "Video montage"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone share during a long phone call?",
    [
      "Life updates",
      "Relationship stories",
      "Work and business",
      "Family news",
      "Plans for the future"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do when a friend moves away?",
    [
      "Stay in touch",
      "Visit them",
      "Send a farewell gift",
      "Help with moving",
      "Plan a reunion"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone ask a friend to keep secret?",
    [
      "Personal relationship issue",
      "Family matter",
      "Private conversation",
      "A surprise plan",
      "Sensitive work issue"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone bring to a picnic?",
    [
      "Snacks",
      "Drinks",
      "Fruit",
      "Sandwiches",
      "Games"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do when two friends disagree?",
    [
      "Listen to both sides",
      "Encourage calm discussion",
      "Help them find common ground",
      "Avoid taking sides",
      "Suggest a break"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone send after meeting someone new?",
    [
      "Send a follow-up message",
      "Share contact details",
      "Connect on social media",
      "Suggest meeting again",
      "Send a thank-you note"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone plan for a group holiday?",
    [
      "Accommodation",
      "Transport",
      "Itinerary",
      "Travel budget",
      "Group activities"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do when a friend gets a new job?",
    [
      "Congratulate them",
      "Celebrate with them",
      "Offer a gift",
      "Share the news",
      "Ask about the new role"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone look forward to at a reunion?",
    [
      "Seeing old friends",
      "Sharing memories",
      "Taking photographs",
      "Catching up",
      "Meeting new people"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do when someone feels left out?",
    [
      "Invite them into the conversation",
      "Sit with them",
      "Ask for their opinion",
      "Introduce them to others",
      "Include them in the activity"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone give as a small appreciation gift?",
    [
      "A book",
      "Flowers",
      "A personalised card",
      "Chocolate",
      "A small useful item"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone ask a friend to recommend?",
    [
      "Restaurant recommendation",
      "Career advice",
      "A reliable service",
      "A good book",
      "Travel suggestions"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone do after a misunderstanding?",
    [
      "Talk it through",
      "Clarify what happened",
      "Apologise",
      "Listen without interrupting",
      "Agree how to move forward"
    ]
  ],
  [
    "Friendship and social life",
    "Among friends, what might someone share when celebrating an achievement?",
    [
      "A congratulatory message",
      "A thoughtful gift",
      "A celebratory meal",
      "A social media post",
      "A toast"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone save toward for several years?",
    [
      "Buying a home",
      "Children's education",
      "Retirement",
      "Starting a business",
      "Buying land"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone pay first after receiving salary?",
    [
      "Rent",
      "Food and groceries",
      "Transport",
      "Utilities",
      "Debt repayment"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone compare before borrowing?",
    [
      "Interest rate",
      "Repayment period",
      "Fees and charges",
      "Total repayment amount",
      "Penalties"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone do when an unexpected bill arrives?",
    [
      "Use emergency savings",
      "Reduce other spending",
      "Borrow responsibly",
      "Negotiate a payment plan",
      "Delay a nonessential purchase"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone use to track spending?",
    [
      "Budget spreadsheet",
      "Banking app",
      "Expense tracker",
      "Notebook",
      "Receipts"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone forget to include in a budget?",
    [
      "Bank charges",
      "Subscriptions",
      "Transport costs",
      "Medical expenses",
      "Unexpected repairs"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone ask a bank to explain?",
    [
      "Account fees",
      "Interest rates",
      "Loan terms",
      "Transaction limits",
      "Security features"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone do before making a big purchase?",
    [
      "Compare prices",
      "Read reviews",
      "Check affordability",
      "Wait and save",
      "Compare payment options"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone keep for emergencies?",
    [
      "Emergency fund",
      "Health insurance",
      "Savings account",
      "Cash reserve",
      "Essential supplies"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone try to reduce every month?",
    [
      "Subscriptions",
      "Eating out",
      "Transport costs",
      "Impulse purchases",
      "Utility usage"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone check before sending a transfer?",
    [
      "Account name",
      "Account number",
      "Bank details",
      "Transfer amount",
      "Recipient identity"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone do when a card is declined?",
    [
      "Check account balance",
      "Try another payment method",
      "Contact the bank",
      "Check card limits",
      "Request a replacement card"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone save for a child's future?",
    [
      "School fees",
      "University tuition",
      "Books and supplies",
      "Skills training",
      "Education savings"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone compare before choosing a provider?",
    [
      "Fees and charges",
      "Interest rates",
      "Customer service",
      "Coverage or benefits",
      "Provider reliability"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone use to pay a household bill?",
    [
      "Bank transfer",
      "Mobile banking app",
      "USSD code",
      "ATM",
      "Online payment portal"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone do when prices rise?",
    [
      "Review the budget",
      "Buy in bulk",
      "Switch to cheaper alternatives",
      "Reduce nonessential spending",
      "Compare suppliers"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone set aside before a holiday?",
    [
      "Transport costs",
      "Accommodation",
      "Meals",
      "Activities and tours",
      "Emergency funds"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone need when opening an account?",
    [
      "Valid identification",
      "Proof of address",
      "Phone number",
      "Initial deposit",
      "Completed application"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone do after noticing an unfamiliar transaction?",
    [
      "Contact the bank immediately",
      "Freeze or block the card",
      "Change passwords",
      "Report the transaction",
      "Review recent activity"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone ask an employer about?",
    [
      "Salary and benefits",
      "Tax deductions",
      "Pension contributions",
      "Allowances",
      "Pay date"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone pay when moving into a new flat?",
    [
      "Rent deposit",
      "Agency or legal fees",
      "Utility connection",
      "Moving costs",
      "Basic furniture"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone use to avoid late fees?",
    [
      "Calendar reminders",
      "Automatic payments",
      "Budget planner",
      "Payment alerts",
      "Standing orders"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone check before signing a loan agreement?",
    [
      "Interest rate",
      "Repayment schedule",
      "Total repayment",
      "Late-payment penalties",
      "Collateral requirements"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone do when a savings goal is reached?",
    [
      "Set a new savings target",
      "Move money to another goal",
      "Investigate suitable options",
      "Celebrate the milestone",
      "Build an emergency reserve"
    ]
  ],
  [
    "Money and personal finance",
    "When managing personal money, what might someone keep as proof of payment?",
    [
      "Receipt",
      "Bank transfer confirmation",
      "Invoice",
      "Payment reference",
      "Email or SMS alert"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do to start the morning well?",
    [
      "Drink water",
      "Eat breakfast",
      "Stretch",
      "Take a shower",
      "Plan the day"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person pack for a long walk?",
    [
      "Water bottle",
      "Comfortable shoes",
      "Phone",
      "Hat or cap",
      "Light snack"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person choose instead of a sugary drink?",
    [
      "Water",
      "Unsweetened tea",
      "Fresh juice",
      "Coconut water",
      "Infused water"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do when feeling stressed?",
    [
      "Take a walk",
      "Practise deep breathing",
      "Talk to someone",
      "Listen to music",
      "Take a break"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person make time for after work?",
    [
      "Exercise",
      "Hobbies",
      "Time with family",
      "Reading",
      "Relaxation"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person remember before going outdoors?",
    [
      "Apply sunscreen",
      "Wear a hat",
      "Carry water",
      "Use sunglasses",
      "Check the weather"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do to improve sleep routine?",
    [
      "Go to bed at a regular time",
      "Avoid screens before bed",
      "Limit late caffeine",
      "Keep the room comfortable",
      "Follow a calming routine"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person include in a balanced meal?",
    [
      "Vegetables",
      "Fruits",
      "Protein",
      "Whole grains",
      "Healthy fats"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person ask a trainer to demonstrate?",
    [
      "Correct exercise technique",
      "Safe lifting",
      "Stretching",
      "Breathing technique",
      "Equipment use"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do when sitting all day?",
    [
      "Stand up regularly",
      "Stretch",
      "Take a short walk",
      "Adjust chair posture",
      "Rest the eyes"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person keep in a first-aid box?",
    [
      "Plasters and bandages",
      "Antiseptic",
      "Gauze",
      "Thermometer",
      "Disposable gloves"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person use to relax after a busy week?",
    [
      "Read a book",
      "Listen to music",
      "Take a walk",
      "Spend time with friends",
      "Take a relaxing bath"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do before a strenuous activity?",
    [
      "Warm up",
      "Drink water",
      "Wear suitable clothing",
      "Check equipment",
      "Start gradually"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person carry on a hot day?",
    [
      "Water bottle",
      "Hat or cap",
      "Sunscreen",
      "Light clothing",
      "Electrolyte drink"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person schedule as a regular check-up?",
    [
      "Dental check-up",
      "Eye examination",
      "Blood pressure check",
      "General health review",
      "Routine screening"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do when they need a mental break?",
    [
      "Step away from work",
      "Take a walk",
      "Sit quietly",
      "Listen to music",
      "Talk to someone"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person choose for an active weekend?",
    [
      "Go for a walk",
      "Play a sport",
      "Visit a park",
      "Ride a bicycle",
      "Swim"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person use to protect their skin?",
    [
      "Sunscreen",
      "Protective clothing",
      "Hat",
      "Sunglasses",
      "Shade"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do to maintain good hygiene?",
    [
      "Wash hands",
      "Brush teeth",
      "Bathe regularly",
      "Wear clean clothes",
      "Keep nails clean"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person avoid before bedtime?",
    [
      "Caffeine",
      "Heavy meals",
      "Alcohol",
      "Screen time",
      "Intense exercise"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do when they feel exhausted?",
    [
      "Rest",
      "Drink water",
      "Take a break",
      "Eat a balanced meal",
      "Review sleep habits"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person prepare for a morning workout?",
    [
      "Workout clothes",
      "Trainers",
      "Water bottle",
      "Towel",
      "Exercise mat"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person keep consistent during a busy month?",
    [
      "Sleep routine",
      "Meal planning",
      "Exercise schedule",
      "Hydration",
      "Personal downtime"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person do to spend more time outside?",
    [
      "Take a walk",
      "Garden",
      "Visit a park",
      "Exercise outdoors",
      "Spend time in nature"
    ]
  ],
  [
    "Everyday wellbeing",
    "To maintain everyday wellbeing, what might a person ask a professional for guidance about?",
    [
      "Nutrition advice",
      "Fitness guidance",
      "Mental health support",
      "Medical advice",
      "Sleep guidance"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might pack before a school outing?",
    [
      "Snacks and drinks",
      "Water bottle",
      "First-aid kit",
      "Change of clothes",
      "Permission slip"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might do when a child refuses bedtime?",
    [
      "Read a bedtime story",
      "Keep a consistent routine",
      "Offer reassurance",
      "Set a clear bedtime",
      "Reduce screen time"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might buy at the start of a school year?",
    [
      "School uniform",
      "School bag",
      "Shoes",
      "Notebooks and stationery",
      "Lunch box"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might ask a child to help with?",
    [
      "Tidy toys",
      "Set the table",
      "Put away clothes",
      "Feed a pet",
      "Water plants"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might prepare for a family road trip?",
    [
      "Snacks and water",
      "First-aid kit",
      "Entertainment",
      "Spare clothes",
      "Travel documents"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might keep ready for a rainy afternoon?",
    [
      "Colouring books",
      "Board games",
      "Storybooks",
      "Indoor toys",
      "Craft supplies"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might do when siblings start arguing?",
    [
      "Separate the children",
      "Listen to each child",
      "Set clear rules",
      "Encourage them to apologise",
      "Help them take turns"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might teach a child before their first day of school?",
    [
      "Follow instructions",
      "Pack a school bag",
      "Practise basic reading",
      "Learn classroom manners",
      "Know their parent's contact"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might look for at a children's birthday party?",
    [
      "Games and activities",
      "Cake",
      "Party decorations",
      "Gift table",
      "Food and drinks"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might do when a child loses a toy?",
    [
      "Look for it",
      "Ask family members",
      "Retrace their steps",
      "Check the last place they played",
      "Offer a replacement if necessary"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might plan during school holidays?",
    [
      "Holiday activities",
      "Family visits",
      "Reading practice",
      "Sports or swimming",
      "Creative hobbies"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might need when travelling with a baby?",
    [
      "Nappies",
      "Baby wipes",
      "Milk or feeding supplies",
      "Change of clothes",
      "Baby carrier or stroller"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might ask relatives to help organise?",
    [
      "Venue booking",
      "Food and refreshments",
      "Transport",
      "Guest invitations",
      "Activity planning"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might do to encourage reading?",
    [
      "Read together",
      "Visit a library",
      "Choose age-appropriate books",
      "Set a daily reading time",
      "Let the child pick a story"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might prepare for a new baby?",
    [
      "Baby clothes",
      "Cot or crib",
      "Nappies",
      "Feeding supplies",
      "Baby bath items"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might keep in a family medicine cabinet?",
    [
      "Thermometer",
      "Plasters",
      "Antiseptic",
      "Prescribed medicines",
      "First-aid supplies"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might do when a child has a school project?",
    [
      "Help with research",
      "Gather materials",
      "Make a project plan",
      "Review the work",
      "Practise the presentation"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might choose for a family game night?",
    [
      "Board games",
      "Card games",
      "Puzzles",
      "Charades",
      "Family quiz"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might teach before a child uses the internet?",
    [
      "Online safety rules",
      "Privacy protection",
      "Never share personal details",
      "Ask before downloading",
      "Report inappropriate content"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might do when a child gets a good result?",
    [
      "Praise the child",
      "Give a small reward",
      "Celebrate together",
      "Tell relatives",
      "Display the result"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might pack for a weekend visit to grandparents?",
    [
      "Clothes and shoes",
      "Toiletries",
      "Favourite toys",
      "Books",
      "Comfort items"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might buy as a reward for good behaviour?",
    [
      "Toy",
      "Book",
      "Bicycle",
      "Art supplies",
      "Special outing"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might do when the family moves house?",
    [
      "Pack and label boxes",
      "Arrange transport",
      "Notify the school",
      "Update the address",
      "Set up the child's room"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might arrange before a parent-teacher meeting?",
    [
      "Review the child's progress",
      "Prepare questions",
      "Bring school reports",
      "Discuss learning needs",
      "Confirm the meeting time"
    ]
  ],
  [
    "Parenting and family life",
    "In a family with children, a parent might keep as a family tradition?",
    [
      "Family meals",
      "Annual celebrations",
      "Storytelling",
      "Holiday visits",
      "Special family traditions"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor notice first at the entrance?",
    [
      "Traditional attire",
      "Decorated entrance",
      "Drummers or musicians",
      "Welcome greetings",
      "Cultural displays"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor wear to show respect?",
    [
      "Traditional attire",
      "Respectful greeting",
      "Head covering where customary",
      "Modest clothing",
      "Appropriate footwear"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor hear during a traditional ceremony?",
    [
      "Drumming",
      "Traditional songs",
      "Praise poetry",
      "Chanting",
      "Dance music"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor buy from local craft sellers?",
    [
      "Beaded jewellery",
      "Woven baskets",
      "Carved wooden items",
      "Local textiles",
      "Pottery"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor do when elders arrive?",
    [
      "Offer a greeting",
      "Stand to welcome them",
      "Make room for them",
      "Offer a seat",
      "Listen respectfully"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor see during a harvest celebration?",
    [
      "Traditional dance",
      "Music and drumming",
      "Local dishes",
      "Colourful clothing",
      "Community procession"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor ask a guide to explain?",
    [
      "History of the community",
      "Meaning of the ceremony",
      "Traditional clothing",
      "Local customs",
      "Significance of symbols"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor take home as a keepsake?",
    [
      "Beaded jewellery",
      "Woven fabric",
      "Carved craft",
      "Pottery",
      "Traditional artwork"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor see at a naming ceremony?",
    [
      "Traditional clothing",
      "Naming prayers or blessings",
      "Family elders",
      "Music and celebration",
      "Food and refreshments"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor do during a community festival?",
    [
      "Join traditional dances",
      "Enjoy local food",
      "Watch performances",
      "Visit craft stalls",
      "Meet community members"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor look for at a cultural exhibition?",
    [
      "Traditional clothing",
      "Artworks and sculpture",
      "Craft demonstrations",
      "Historical objects",
      "Cultural photographs"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor hear from a traditional musician?",
    [
      "Drumming",
      "Talking drums",
      "Flute music",
      "Traditional songs",
      "Praise singing"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor see at a local art market?",
    [
      "Handmade jewellery",
      "Textiles",
      "Pottery",
      "Wood carvings",
      "Paintings"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor bring when visiting a host family?",
    [
      "Food or refreshments",
      "A small gift",
      "Fruit",
      "Traditional fabric",
      "A greeting card"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor do during a dance performance?",
    [
      "Join the dance",
      "Clap along",
      "Watch the performers",
      "Record the performance",
      "Encourage the dancers"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor look for at a heritage site?",
    [
      "Historical artefacts",
      "Traditional architecture",
      "Guided tours",
      "Cultural symbols",
      "Local stories"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor see at a traditional wedding?",
    [
      "Traditional attire",
      "Family procession",
      "Music and dancing",
      "Ceremonial greetings",
      "Food and hospitality"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor ask about when visiting a village?",
    [
      "Local history",
      "Traditional occupations",
      "Community customs",
      "Local language",
      "Historic landmarks"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor buy from a local food stall?",
    [
      "Local snacks",
      "Traditional meals",
      "Roasted food",
      "Regional delicacies",
      "Fresh drinks"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor see during a national celebration?",
    [
      "Join the dance",
      "Follow the steps",
      "Clap to the rhythm",
      "Encourage the performers",
      "Invite others to join"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor do when invited to join a dance?",
    [
      "Carved wood",
      "Beadwork",
      "Pottery",
      "Weaving",
      "Traditional painting"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor look for at a craft workshop?",
    [
      "Folktales",
      "Ancestral stories",
      "Moral lessons",
      "Community history",
      "Legends"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor hear during a storytelling session?",
    [
      "Beads and jewellery",
      "Traditional fabric",
      "Embroidery",
      "Headwear",
      "Ceremonial accessories"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor see in a traditional outfit?",
    [
      "Traditional dancers",
      "Colourful costumes",
      "Drummers",
      "Festival procession",
      "Decorated floats"
    ]
  ],
  [
    "African culture and community",
    "At a community or cultural gathering in Africa, what might a visitor take a photograph of at a festival?",
    [
      "Traditional dancers",
      "Musicians",
      "Cultural costumes",
      "Craft displays",
      "Festival decorations"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user post to celebrate a milestone?",
    [
      "Photo or video",
      "Celebratory message",
      "Thank-you post",
      "Achievement announcement",
      "Milestone graphic"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user do after receiving a suspicious message?",
    [
      "Block the sender",
      "Report the message",
      "Avoid clicking links",
      "Verify the sender",
      "Delete the message"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user share in a family group?",
    [
      "Family photographs",
      "Voice notes",
      "Event invitations",
      "Funny videos",
      "Family updates"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user check before publishing a photo?",
    [
      "Check who is visible",
      "Review the background",
      "Check privacy settings",
      "Get permission from others",
      "Check the caption"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user mute to avoid distractions?",
    [
      "Noisy group chat",
      "Unwanted notifications",
      "Spam accounts",
      "Distracting conversations",
      "Repeated promotional posts"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user do when a post gets many comments?",
    [
      "Reply to comments",
      "Thank followers",
      "Pin a useful comment",
      "Share the post again",
      "Check the engagement"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user use to protect an account?",
    [
      "Two-factor authentication",
      "Strong password",
      "Login alerts",
      "Biometric lock",
      "Recovery email or phone"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user look for in a creator's profile?",
    [
      "Clear biography",
      "Consistent content",
      "Portfolio or work samples",
      "Contact details",
      "Audience engagement"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user do when a group becomes too noisy?",
    [
      "Mute notifications",
      "Archive the chat",
      "Leave the group",
      "Ask admins to reduce spam",
      "Turn on Do Not Disturb"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user share during a live event?",
    [
      "Live video",
      "Event photographs",
      "Location update",
      "Behind-the-scenes clips",
      "Live commentary"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user use to edit a short video?",
    [
      "Video editing app",
      "Trim and crop tools",
      "Captions and subtitles",
      "Music and sound effects",
      "Colour correction"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user do after sending a message to the wrong chat?",
    [
      "Delete the message for everyone",
      "Apologise to the recipient",
      "Explain the mistake",
      "Send a correction",
      "Check the chat before sending again"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user check before accepting a friend request?",
    [
      "Mutual friends",
      "Profile authenticity",
      "Recent activity",
      "Shared interests",
      "Suspicious links or requests"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user follow to learn a new skill?",
    [
      "Educational creators",
      "Online courses",
      "Tutorial channels",
      "Professional communities",
      "Industry newsletters"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user do when an account is impersonated?",
    [
      "Report the fake profile",
      "Warn followers",
      "Contact the platform",
      "Secure the real account",
      "Share the official profile link"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user use to organise online work?",
    [
      "Calendar app",
      "Task management app",
      "Cloud documents",
      "Project board",
      "Shared spreadsheet"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user share to promote a small business?",
    [
      "Product photographs",
      "Customer testimonials",
      "Promotional video",
      "Price list",
      "Business contact details"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user do when a video buffers repeatedly?",
    [
      "Check internet connection",
      "Lower video quality",
      "Restart the app",
      "Close other apps",
      "Move to a stronger signal"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user look for before joining an online community?",
    [
      "Community rules",
      "Active moderation",
      "Relevant discussions",
      "Member quality",
      "Privacy and safety"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user use to save an interesting post?",
    [
      "Save or bookmark the post",
      "Copy the link",
      "Add it to a collection",
      "Take a screenshot",
      "Share it with yourself"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user do after forgetting a password?",
    [
      "Use password recovery",
      "Verify identity",
      "Reset the password",
      "Check recovery email",
      "Enable two-factor authentication"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user check before forwarding breaking news?",
    [
      "Verify the original source",
      "Check the publication date",
      "Compare trusted news outlets",
      "Read beyond the headline",
      "Confirm images and videos"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user use to create a group poll?",
    [
      "Use the app's poll feature",
      "Write clear options",
      "Set a poll duration",
      "Share it in the group",
      "Invite members to vote"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user do when strangers leave abusive comments?",
    [
      "Block the abusive account",
      "Report the comments",
      "Hide or delete comments",
      "Restrict the account",
      "Save evidence if necessary"
    ]
  ],
  [
    "Digital and social media",
    "On social media or a messaging app, what might a user share to remember a special occasion?",
    [
      "Photographs",
      "Video montage",
      "Personal message",
      "Event recap",
      "Thank-you post"
    ]
  ]
];
export default rows.map(([category,q,answers,extraAnswers]) => ({
  category,
  q,
  a: answers.map((answer,index) => [answer,scores[index]]),
  extraAnswers: Array.isArray(extraAnswers) ? extraAnswers : []
}));
