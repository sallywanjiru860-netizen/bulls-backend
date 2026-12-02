export interface ContentSection {
  heading: string;
  body: string;
}

export interface ContentPage {
  eyebrow: string;
  title: string;
  intro: string;
  imageUrl: string;
  sections: ContentSection[];
}

export interface SiteContent {
  branding: {
    tagline: string;
    logoUrl: string;
    primaryColor: string;
    accentColor: string;
  };
  images: {
    hero: string;
    heroImages: string[];
    shopHero: string;
    story: string;
    footer: string;
    footerImages: string[];
  };
  home: {
    heroEyebrow: string;
    heroTitle: string;
    heroAccent: string;
    heroEnding: string;
    heroPrimaryCta: string;
    heroSecondaryCta: string;
    spotlightLabel: string;
    spotlightEmptyTitle: string;
    spotlightEmptyText: string;
    categoriesEyebrow: string;
    categoriesTitle: string;
    featuredEyebrow: string;
    featuredTitle: string;
    featuredEmptyTitle: string;
    featuredEmptyText: string;
    storyEyebrow: string;
    storyTitle: string;
    storyText: string;
    storyCardTitle: string;
    storyCardText: string;
    differenceEyebrow: string;
    differenceTitle: string;
    differenceAccent: string;
    differenceItems: ContentSection[];
    closingEyebrow: string;
    closingTitle: string;
    closingAccent: string;
    closingCta: string;
    shopEyebrow: string;
    shopTitle: string;
    shopText: string;
    shopSearchText: string;
    shopCategoryText: string;
    shopLoadMore: string;
    shopSearchEmptyTitle: string;
    shopSearchEmptyText: string;
    shopCategoryEmptyTitle: string;
    shopCategoryEmptyText: string;
    shopEmptyTitle: string;
    shopEmptyText: string;
    categoriesEmptyTitle: string;
    categoriesEmptyText: string;
  };
  footer: {
    aboutText: string;
    exploreTitle: string;
    contactTitle: string;
    helpTitle: string;
    connectedTitle: string;
    connectedText: string;
    closingText: string;
  };
  pages: Record<"about" | "faq" | "deliveryReturns" | "privacy" | "terms" | "contact" | "categories", ContentPage>;
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  branding: {
    tagline: "Shop Smart. Live Elegant.",
    logoUrl: "",
    primaryColor: "#211d19",
    accentColor: "#f0b64d",
  },
  images: { hero: "", heroImages: [], shopHero: "", story: "", footer: "", footerImages: [] },
  home: {
    heroEyebrow: "A little more you, every day",
    heroTitle: "Find your",
    heroAccent: "feel-good",
    heroEnding: "piece.",
    heroPrimaryCta: "Explore the collection",
    heroSecondaryCta: "Browse categories",
    spotlightLabel: "In the spotlight",
    spotlightEmptyTitle: "A thoughtful edit",
    spotlightEmptyText: "Find something for the everyday and the moments worth dressing up for.",
    categoriesEyebrow: "A THOUGHTFUL EDIT",
    categoriesTitle: "Explore the collection",
    featuredEyebrow: "A FEW GOOD FINDS",
    featuredTitle: "Featured pieces",
    featuredEmptyTitle: "Fresh finds are on their way",
    featuredEmptyText: "We’re preparing the collection. Browse the shop to see what’s available now.",
    storyEyebrow: "MADE FOR YOUR EVERYDAY",
    storyTitle: "Good style should feel easy.",
    storyText: "Explore a thoughtful edit of the pieces you’ll reach for again and again.",
    storyCardTitle: "Find your new favourite",
    storyCardText: "Browse the latest pieces, chosen with care.",
    differenceEyebrow: "THE BOUTIQUE DIFFERENCE",
    differenceTitle: "Little things,",
    differenceAccent: "done thoughtfully.",
    differenceItems: [
      { heading: "Considered collection", body: "Find pieces selected for quality, versatility, and a little everyday joy." },
      { heading: "Simple, secure checkout", body: "Choose the payment and fulfilment option that works best for you." },
      { heading: "Here when you need us", body: "Get in touch with the shop for help with your order or a product." },
    ],
    closingEyebrow: "YOUR NEXT FAVOURITE IS HERE",
    closingTitle: "Make room for",
    closingAccent: "something lovely.",
    closingCta: "Shop the collection",
    shopEyebrow: "A THOUGHTFUL EDIT",
    shopTitle: "The collection",
    shopText: "Browse the full collection, or use the category filters to find a particular kind of piece.",
    shopSearchText: "Browse matching pieces below, or use a category filter to narrow your search.",
    shopCategoryText: "Explore pieces in {category}, or choose another category to see more.",
    shopLoadMore: "Load more pieces",
    shopSearchEmptyTitle: "No pieces matched that search",
    shopSearchEmptyText: "Try a different search, or browse all available pieces.",
    shopCategoryEmptyTitle: "No pieces in this category yet",
    shopCategoryEmptyText: "There are no products to show here right now. Please check back soon.",
    shopEmptyTitle: "The collection is being refreshed",
    shopEmptyText: "There are no products to show here right now. Please check back soon.",
    categoriesEmptyTitle: "Categories are being refreshed",
    categoriesEmptyText: "Browse all currently available products or check back soon.",
  },
  footer: {
    aboutText: "A considered collection for the way you live.",
    exploreTitle: "Explore",
    contactTitle: "Contact",
    helpTitle: "Help & information",
    connectedTitle: "Stay connected",
    connectedText: "Questions about a piece or an order? We’d love to hear from you.",
    closingText: "Thoughtful style, made easy.",
  },
  pages: {
    about: {
      eyebrow: "A LITTLE ABOUT US",
      title: "Welcome to {storeName}",
      intro: "A local boutique bringing together a thoughtful selection for everyday life and special moments.",
      imageUrl: "",
      sections: [
        { heading: "Chosen with care", body: "We believe shopping should feel personal and easy. Browse the collection online, then choose the pieces that feel right for you." },
        { heading: "A simple way to shop", body: "Browse by category or search the collection, then open a piece to check its description, price, and listed availability. Add your choices to your bag, review the order summary, and see the available payment and fulfilment options at checkout." },
        { heading: "Find us in town", body: "Our boutique is based in town. Contact us for the current address." },
      ],
    },
    faq: {
      eyebrow: "QUICK ANSWERS",
      title: "Frequently asked questions",
      intro: "A few helpful details about shopping, payment, delivery, and getting support.",
      imageUrl: "",
      sections: [
        { heading: "How do I place an order?", body: "Choose an item, add it to your bag, and continue to checkout. You can also contact us to order through WhatsApp." },
        { heading: "Which payment methods are available?", body: "Available payment options include {paymentMethods}. The options at checkout are always up to date." },
        { heading: "Can I collect my order from the boutique?", body: "{pickupStatus}" },
        { heading: "How much does delivery cost?", body: "The current delivery fee is {deliveryFee}. {freeDeliveryStatus} Your exact delivery charge is shown at checkout." },
        { heading: "How can I check my order?", body: "After ordering, use the order page in the same browser session. If you need help, contact the shop with your order number." },
        { heading: "What is your return or exchange policy?", body: "Please contact the shop before ordering or returning an item to confirm the current return or exchange terms." },
        { heading: "What if I do not receive the M-Pesa prompt?", body: "Your order is created before the payment prompt is requested. Check the message on your order page; if the prompt did not arrive, contact the shop with your order number rather than placing a duplicate order." },
        { heading: "Can I change or cancel an order after checkout?", body: "Contact the shop as soon as possible with your order number; the shop can confirm whether a change is possible." },
        { heading: "How can I ask about a product?", body: "Open the product page for its description, price, and listed availability. For anything not covered there, contact the shop and mention the product name." },
      ],
    },
    deliveryReturns: {
      eyebrow: "ORDER FULFILMENT",
      title: "Delivery & returns",
      intro: "Here is what is currently configured for delivery and pickup. Contact the shop if you need details for your location or order.",
      imageUrl: "",
      sections: [
        { heading: "Delivery", body: "The current delivery fee is {deliveryFee}. {freeDeliveryStatus} The shop will confirm available delivery locations and timing." },
        { heading: "Pickup", body: "{pickupStatus}" },
        { heading: "Returns and exchanges", body: "Please contact the shop before sending or bringing an item back. Do not assume a return or exchange has been approved until the shop confirms it." },
      ],
    },
    privacy: {
      eyebrow: "CUSTOMER INFORMATION",
      title: "Privacy notice",
      intro: "A plain-language summary of information used by this storefront. Review and approve your full privacy policy before launch.",
      imageUrl: "",
      sections: [
        { heading: "Information used for an order", body: "When you check out, the storefront asks for your name and phone number, and optionally your email address. For delivery, it also asks for a delivery address. Your selected products, quantities, fulfilment choice, and any order note are submitted with the order." },
        { heading: "Why it is used", body: "The information is sent to the shop’s service to create and manage your order, arrange fulfilment, and contact you about the order. The storefront does not include a newsletter sign-up." },
        { heading: "Order tracking in this browser", body: "To show your order status, the storefront keeps an order access token in this browser’s session storage. Order tracking may not be available from another browser or after the browser session ends." },
        { heading: "Your shopping bag on this device", body: "The items and quantities in your bag are saved in this browser’s local storage so they remain available when you return on the same device." },
        { heading: "Questions or data requests", body: "Contact the boutique with questions about information associated with your order." },
      ],
    },
    terms: {
      eyebrow: "SHOPPING INFORMATION",
      title: "Terms of service",
      intro: "Please read this customer guidance before placing an order. Review and approve these terms before launch.",
      imageUrl: "",
      sections: [
        { heading: "Product details and prices", body: "Prices are displayed in Kenyan shillings. Review the product details and the final total, including any delivery charge shown at checkout, before submitting your order." },
        { heading: "Placing an order", body: "Submitting checkout sends your order details to the boutique. Keep the order number shown after submission so you can check its status or ask the shop for help." },
        { heading: "Payment and fulfilment", body: "Payment and fulfilment options shown at checkout depend on the shop’s current configuration. Confirm delivery timing, service area, and return or exchange terms with the shop before ordering." },
        { heading: "Need help?", body: "For a question about these terms or an existing order, contact the boutique directly." },
      ],
    },
    contact: {
      eyebrow: "WE’RE HERE TO HELP",
      title: "Contact the shop",
      intro: "Need help choosing a piece or have a question about an order? Get in touch with the boutique.",
      imageUrl: "",
      sections: [
        { heading: "Talk to us", body: "To help us look into your question, include the product name or your order number. For delivery questions, mention your area." },
        { heading: "Visit us", body: "For order questions, include your order number when you contact us." },
      ],
    },
    categories: {
      eyebrow: "BROWSE BY MOOD",
      title: "Shop by category",
      intro: "Find just the right thing, one thoughtful category at a time.",
      imageUrl: "",
      sections: [],
    },
  },
};
