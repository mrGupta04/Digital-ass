const { nanoid } = require("nanoid");
const bcrypt = require("bcryptjs");

async function seedStoreIfNeeded(store, persistStore) {
  if (!store.users.length) {
    store.users.push({
      id: nanoid(),
      name: "Platform Admin",
      email: "admin@golfcharity.local",
      passwordHash: bcrypt.hashSync("admin123", 10),
      role: "admin",
      subscription: null,
      createdAt: new Date().toISOString()
    });
  }

  if (!store.charities.length) {
    store.charities = [
      {
        id: nanoid(),
        name: "Junior Golf Access Fund",
        description: "Brings golf coaching and kit access to low-income students.",
        location: "London",
        featured: true,
        imageUrl: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211",
        upcomingEvents: ["Spring Junior Open - 2026-05-12", "Equipment Drive - 2026-06-20"]
      },
      {
        id: nanoid(),
        name: "Green Recovery Trust",
        description: "Supports local environmental restoration and community events.",
        location: "Manchester",
        featured: false,
        imageUrl: "https://images.unsplash.com/photo-1473448912268-2022ce9509d8",
        upcomingEvents: ["Riverbank Clean-Up Golf Day - 2026-05-28"]
      },
      {
        id: nanoid(),
        name: "Golf For Veterans",
        description: "Sports-led rehab and wellbeing support for military veterans.",
        location: "Birmingham",
        featured: false,
        imageUrl: "https://images.unsplash.com/photo-1535131749006-b7f58c99034b",
        upcomingEvents: ["Veterans Invitational - 2026-04-18", "Wellbeing Clinic Day - 2026-07-02"]
      }
    ];
  }

  await persistStore();
}

module.exports = {
  seedStoreIfNeeded
};
