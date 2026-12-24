/* WickRoads public data: fee tables (for display and live totals) and road alerts.
   Accounts, vehicles, licences, fines and payments live in the Turso database and are fetched from /api. */
window.WICK_DATA = {
  agency: "WickRoads",
  country: "Micronation of Greenwick",
  currency: "G$",

  regoFees: {
    "Private car": { "3": 86, "6": 142, "12": 268 },
    "Motorcycle": { "3": 48, "6": 80, "12": 148 },
    "Commercial utility": { "3": 128, "6": 220, "12": 412 }
  },
  transferFee: 34.5,
  licenceRenew: { "5": 210, "10": 360 },
  replaceFee: 38,
  replaceCardFee: 38,
  seniorsDiscount: 0.5,

  vehicleTypes: ["Private car", "Motorcycle", "Commercial utility"],

  roadAlerts: [
    {
      level: "red", label: "Road closed", title: "Central Bridge, Wickford",
      detail: "Closed both ways until 6 pm for bridge deck repairs. Use Ferry Lane or the North Ring."
    },
    {
      level: "amber", label: "Delays", title: "Meadowbank Highway, East Fen",
      detail: "30 minute delays westbound after a fallen tree. One lane is open under traffic control."
    },
    {
      level: "blue", label: "Roadworks", title: "Old Quay Parade, Port Wexley",
      detail: "Night works 8 pm – 5 am until 12 January. Speed limit reduced to 40 km/h."
    }
  ]
};
