/* WickRoads public data: fee tables (for display and live totals) and road alerts.
   Greenwick facts follow the Commonwealth of Greenwick: capital Elderview; states Eldermoor, Westmarch and Northwell.
   Accounts, vehicles, licences, fines and payments are stored in the Turso database and fetched from /api. */
window.WICK_DATA = {
  agency: "WickRoads",
  country: "Commonwealth of Greenwick",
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
      level: "red", label: "Road closed", title: "Clearwater Coast Road, Clearwater",
      detail: "Closed both ways until 6 pm for sea wall repairs. Use Oakridge Road and the Elderview Parkway instead."
    },
    {
      level: "amber", label: "Delays", title: "Northern Ranges Highway near Northbridge",
      detail: "30 minute delays northbound after a landslip. One lane is open under traffic control."
    },
    {
      level: "blue", label: "Roadworks", title: "Kingsport Road, Northbridge",
      detail: "Night works 8 pm – 5 am until 12 January. Speed limit reduced to 40 km/h through the works."
    }
  ]
};
