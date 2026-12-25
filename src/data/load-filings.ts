// What each open FERC case about large loads is, in plain words: the dropdown under "Open at FERC
// now" on Currents' Large Loads tab. Read by hand on FILINGS_READ from the filing or order that
// opened the docket (and FERC's newest order in it, for the cases FERC started). Nothing here says
// where a case stands: its status, deadlines and counts come from currents-loads.json, so a summary
// stays true when FERC acts. A case the build finds later has no entry and shows the filing's words.
export const FILINGS_READ = '2026-12-25'

export interface FilingSummary {
  what: string
  /** what would change, or what FERC told the operator to do */
  points: string[]
  /** the question in front of FERC */
  asks: string
}

export const LOAD_FILINGS: Record<string, FilingSummary> = {
  // ---------- PJM ----------
  'ER27-531': {
    what: 'PJM’s main answer to FERC’s large load order. It sets up the Fast Energization Process, one 12-month study that looks at new generators and new large loads together, and adds three new kinds of transmission service.',
    points: [
      'Loads of 50 MW or more would go on a registry and be studied before their service starts or grows.',
      'New services: Interim NITS while upgrades are built, Firm Contract Demand, and Non-Firm Contract Demand for loads that can cut back.',
      'A site with its own generation could subtract no more than 50 MW of it from its load, with three exemptions, including a three-year transition.',
      'The first study window would open in late November 2027, and the first cycle would finish in 2029.',
    ],
    asks: 'Whether the study process and new services are just and reasonable. PJM asked for a ruling within 120 days of November 16, 2026, and says the filing should also close FERC’s own case, EL26-67.',
  },
  'ER27-520': {
    what: 'The PJM transmission owners’ half of the answer: who pays for the lines and stations that large loads need. It pairs with PJM’s study process in ER27-531.',
    points: [
      'A large load customer would sign a Cost Recovery Agreement of at least ten years with a minimum payment, a shortfall charge and security behind it.',
      'Upgrade costs would fall on the zones with the new large loads for 15 years, then be shared under PJM’s regular regional method.',
      'New generators in the same study would pay their share as a fee over 15 years.',
      'It sets the rates for Interim NITS and the two contract demand services, with penalties for using more than was reserved.',
    ],
    asks: 'Whether this split protects other customers from paying for large loads that arrive late, arrive smaller or never arrive.',
  },
  'ER27-522': {
    what: 'Operating rules for data centers and similar sites, so that they do not all drop off the grid at once when voltage dips. PJM points to a 3.9 GW loss of load on July 22, 2026.',
    points: [
      'It covers any large load with 25 MW or more running through power electronics.',
      'These sites would have to ride through voltage and frequency disturbances. The details would go in PJM’s manuals.',
      'It makes room for later rules on ramp rates, remote disconnection, telemetry and maintenance outages.',
      'Existing sites are covered too, and some of them get extra time.',
    ],
    asks: 'Whether to accept the rules from January 16, 2027. PJM says FERC may split off the ride-through part and approve it first.',
  },
  'ER27-454': {
    what: 'PJM’s second version of a one-time purchase of new power supply, needed because its capacity auctions are falling short as large loads grow. FERC accepted the first version in September but questioned three parts, and this filing rewrites them.',
    points: [
      'Costs would go to the zones that report new large load between summer 2026 and 2028/29, not to zones picked from a forecast.',
      'A supplier of customers whose zone leaves PJM would still owe its share.',
      'Collateral rules get easier: a new credit rate, at least 75 days to post, and surety bonds accepted along with cash and letters of credit.',
      'PJM also asks to skip a separate backstop auction that its rules would otherwise require after three short auctions in a row.',
    ],
    asks: 'Whether the new cost split, exit rule and collateral terms fix what FERC questioned. PJM asked for an order by January 29, 2027.',
  },
  'EL26-108': {
    what: 'The case FERC opened alongside its September 29 order on PJM’s backstop purchase. It lets FERC rewrite the rules itself if PJM’s own fix is not good enough.',
    points: [
      'It covers three questions only: how the cost is split, what happens when a transmission owner leaves PJM, and how much collateral suppliers must post.',
      'It is a paper hearing, argued in written briefs without a courtroom.',
      'FERC said a new filing from PJM could make this case unnecessary. That filing is ER27-454.',
    ],
    asks: 'Whether those three parts of the backstop rules need to be replaced, and with what.',
  },
  'EL26-67': {
    what: 'FERC’s own case against PJM’s rules. On June 18, 2026 it said they appear unfair because they do not say how large loads are studied, served or charged, and told PJM and its transmission owners to defend the rules or change them.',
    points: [
      'FERC wanted a clear application, study and set of operating rules, and suggested studies take no more than 60 to 90 days.',
      'It wanted upgrade costs made public and an agreement that keeps those costs off other customers.',
      'It wanted service options for loads willing to cut back.',
      'The answers came as three filings: ER27-531, ER27-520 and ER27-522.',
    ],
    asks: 'Whether those filings settle its concerns, so that this case can close.',
  },
  'EL25-49': {
    what: 'The older PJM case on co-location, meaning a data center wired directly to a power plant. FERC opened it in February 2025, joined it with a complaint from Constellation, and has since ordered PJM to write new rules.',
    points: [
      'FERC found PJM’s rules unfair because they did not say what service a co-located load must take or pay for.',
      'It ordered three new services: Interim NITS, Firm Contract Demand and Non-Firm Contract Demand.',
      'It later extended them to loads with generation behind their own meter.',
      'On December 17, 2026 it kept its earlier results, clarified some points and accepted one of PJM’s compliance filings.',
    ],
    asks: 'How the new services are priced and written. PJM and its transmission owners put those terms in ER27-531 and ER27-520.',
  },
  // ---------- MISO ----------
  'ER27-526': {
    what: 'MISO’s main answer to FERC’s large load order, filed with its transmission owners. It creates a required study for large loads, called the Large Load Project Review, and agreements that make each load pay for the upgrades it causes.',
    points: [
      'The study would run three times a year, with a $250,000 fee that is not refunded and a $100,000 study deposit.',
      'Two cost recovery agreements would set a minimum payment backed by security, even if the project is withdrawn.',
      'Interim NITS would let a load start before its upgrades are done, and Firm Service Step Up would move it to full service in stages.',
      'A public dashboard would show each upgrade and its estimated cost.',
    ],
    asks: 'Whether the review, the cost agreements and the new service options are just and reasonable. MISO’s first application deadline would be March 1, 2027.',
  },
  'ER27-527': {
    what: 'A permanent flexible service called GRITS. A large load would choose how much of its power is firm and how much can be cut off.',
    points: [
      'The firm part could be anything from zero up to the load’s full limit. A 500 MW site could take 200 MW firm and 300 MW non-firm.',
      'The non-firm part would shut off when the local power price passes $100 per MWh, or when MISO is short of supply.',
      'MISO says that price would have allowed service in more than 95% of hours.',
      'It could not start before January 1, 2029, because MISO’s market software has to be rebuilt.',
    ],
    asks: 'Whether to approve the framework now so that MISO can start the software. The rates would come later.',
  },
  'ER27-25': {
    what: 'A fast lane, called LARS, that studies a big new load and the power plant that will serve it at the same time, in about 120 days.',
    points: [
      'The load must be 200 MW or more, and the plant must be in the same local zone.',
      'The plant’s size is capped at 150% of the load’s peak.',
      'Each study period would take ten applications.',
      'The plant’s grid agreement would end if the load leaves within its first 15 years.',
    ],
    asks: 'Whether to allow the fast lane. FERC’s November 30 letter asked MISO what counts as a load leaving, whether the plant may sell power to anyone else, and how outages would be studied.',
  },
  'ER26-3650': {
    what: 'What a large load in MISO must prove and install so that it does not upset the grid.',
    points: [
      'It covers loads of 50 MW or more, with tougher rules for computing loads.',
      'Loads would share models, forecasts and live data, and computing loads would add high-speed monitors.',
      'Computing loads would have limits on how fast they ramp up and down.',
      'They would have to stay connected through short voltage and frequency disturbances.',
    ],
    asks: 'Whether the requirements are clear and fair. FERC asked how MISO decides that several tenants count as one load and when it would excuse a site from ride-through.',
  },
  'ER26-3552': {
    what: 'A quicker connection agreement for a power plant that only serves a load at the same substation and never sends power out to the grid.',
    points: [
      'The plant and the load must share a substation and a voltage level.',
      'The study would be shorter, because the plant puts little or nothing on the wider system.',
      'The load could still draw power from the grid, but could not subtract the plant’s output from what it owes for service.',
    ],
    asks: 'Whether MISO may depart from FERC’s standard generator rules this way. FERC’s questions covered posting study results, market offer limits and how much the plant counts toward supply needs.',
  },
  'EL26-70': {
    what: 'FERC’s own case against MISO’s rules. On June 18, 2026 it said they appear unfair because they lack clear terms for large and co-located loads, and told MISO and its transmission owners to defend or change them.',
    points: [
      'FERC wanted a clear study process, public upgrade costs, a cost recovery agreement and options for flexible loads.',
      'It also wanted rules for generators close to a large load.',
      'MISO’s answers are spread over five filings: ER26-3552, ER26-3650, ER27-25, ER27-526 and ER27-527.',
    ],
    asks: 'Whether those filings settle its concerns, so that this case can close.',
  },
  // ---------- SPP ----------
  'ER27-559': {
    what: 'Fills gaps FERC found in SPP’s process for high impact large loads (HILLs), and spells out how generators on private or local wires are studied.',
    points: [
      'Every large load study would have to consider grid-enhancing technologies and explain the result.',
      'The operating rules for these loads would be written into their service agreements.',
      'Upgrades and their costs would be searchable in one place on SPP’s website.',
      'A new term, Non-Transmission Facility, settles how generation behind a customer’s meter or on local wires gets studied and registered.',
    ],
    asks: 'Whether this answers the study, transparency and co-location parts of its June order to SPP.',
  },
  'ER27-577': {
    what: 'A cap on how much of a new load’s grid upgrades other SPP customers have to share. SPP calls it the Load Safe Harbor Limit.',
    points: [
      'The customer would pay any upgrade cost above $25 million or $500,000 per MW, whichever is less.',
      'It would pay that part over as long as 40 years and post security for it.',
      'It applies to every request for a new or changed delivery point, not only data centers.',
      'State regulators in SPP backed it 14 to 1. Two of SPP’s member committees did not approve it.',
    ],
    asks: 'Whether the cap does enough to stop costs from shifting onto other customers.',
  },
  'ER27-578': {
    what: 'A new service, called PALS, for loads that will only run when power is cheap. It is SPP’s version of non-firm contract demand service.',
    points: [
      'The load bids for power, and its bid can go no higher than $25 per MWh.',
      'It is cut before firm customers and carries no duty to line up its own supply.',
      'Terms run one to ten years, with no upgrades built for it.',
      'SPP is aiming to have it running in the second quarter of 2028.',
    ],
    asks: 'Whether to approve the service. SPP asked for an order by February 17, 2027 so that it can begin the software.',
  },
  'EL26-68': {
    what: 'FERC’s own case against SPP’s rules. FERC praised SPP’s “bold and proactive steps” on large loads on June 18, 2026, but said its rules still appear unfair in some places.',
    points: [
      'The largest gap was cost: nothing made sure a large load pays for upgrades if it never shows up.',
      'FERC also asked for flexible service, public upgrade costs and clearer co-location rules.',
      'SPP answered with ER27-559, ER27-577 and ER27-578.',
    ],
    asks: 'Whether those filings settle its concerns, so that this case can close.',
  },
  // ---------- NYISO ----------
  'ER27-517': {
    what: 'New York’s main answer to FERC’s large load order: a new study process for large loads, and two kinds of service based on whether the grid can carry them.',
    points: [
      'It covers loads of 50 MW or more, studied in groups in two phases.',
      'A load that does no harm to supply or reliability would get Firm Withdrawal Service. One that does would get Non-Firm, unless the problem is fixed.',
      'Non-firm loads could not bid above $200 per MWh, so they would shut off when prices reach that level.',
      'The study rules would start February 1, 2027, and most of the market rules June 1, 2028.',
    ],
    asks: 'Whether New York may use its own design in place of the three services FERC created for PJM.',
  },
  'ER27-529': {
    what: 'The New York utilities’ half of the answer: the contracts a large load signs, and how it pays for upgrades.',
    points: [
      'A large load would pay all of the upgrade costs assigned to it over 15 years, through a rate only large loads pay.',
      'It would post security that the utility can draw on if the project is dropped.',
      'Four standard contracts cover cost recovery, security, studies and interconnection.',
      'Delivery rates would stay with New York’s state regulators.',
    ],
    asks: 'Whether the contracts protect other customers, and whether to leave delivery rates to the state for now.',
  },
  'ER27-518': {
    what: 'LS Power Grid New York’s own way to charge for upgrades that large loads need. It owns transmission lines in the state but has no retail customers.',
    points: [
      'The customer would owe a minimum payment each year for 20 years for each upgrade.',
      'Security during construction and operation, plus a termination fee, would cover a load that comes late, shrinks or leaves.',
      'No upgrade is on the list yet, so nobody would be charged at first.',
    ],
    asks: 'Whether the cost recovery agreement and its billing rules are just and reasonable.',
  },
  'EL26-69': {
    what: 'FERC’s own case against New York’s rules. On June 18, 2026 it said they appear unfair because they lack clear terms for large and co-located loads.',
    points: [
      'FERC wanted a clear definition, study process, operating rules and cost recovery agreement.',
      'It also wanted service options for flexible loads and rules for co-location.',
      'The answers are three filings: ER27-517 from the grid operator, ER27-529 from the utilities and ER27-518 from LS Power.',
    ],
    asks: 'Whether those filings settle its concerns, so that this case can close.',
  },
  // ---------- CAISO ----------
  'ER27-532': {
    what: 'The California grid operator’s part of the answer: a definition of large load, technical rules and an early, interruptible way to connect. The utilities handle applications and costs in their own filings.',
    points: [
      'A large load is a site with a peak of 50 MW or more on the CAISO grid.',
      'Flexible Interim Load Interconnection (FILI) would let a load start before upgrades finish, if it can be cut back.',
      'Generators would have to say if they plan to serve a load at the same site.',
      'California would not make a large load bring its own generation.',
    ],
    asks: 'Whether this split of duties between CAISO and the utilities covers everything in its June order.',
  },
  'ER27-513': {
    what: 'Pacific Gas and Electric’s rules for connecting large loads to its transmission lines.',
    points: [
      'Applicants would pay a $25,000 fee, a $500,000 deposit and $1,000 per MW in security.',
      'Loads that do not affect each other would be studied one at a time, and the rest in a group.',
      'A Cost Assurance Agreement would keep upgrade costs from shifting to other customers.',
      'Loads could start early on an interruptible interim service.',
    ],
    asks: 'Whether PG&E’s process and four new standard agreements are just and reasonable.',
  },
  'ER27-508': {
    what: 'Southern California Edison’s rules for connecting large loads to its transmission lines.',
    points: [
      'A new 15-year agreement, the TSRA, would set the security, minimum yearly payment and operating rules.',
      'A customer that leaves early would owe an exit fee equal to all the security still required.',
      'A 60-day study would check whether a load can start early on interruptible service.',
    ],
    asks: 'Whether Edison’s process and payment terms are just and reasonable.',
  },
  'ER27-521': {
    what: 'San Diego Gas & Electric’s rules for connecting large loads to its transmission lines.',
    points: [
      'Applicants would pay a $50,000 fee and study deposits of $100,000 to $200,000 for each study.',
      'Each study would aim to finish in 60 days.',
      'The customer would post security equal to the lifetime cost of its upgrades, and hold it until ten years after they enter service.',
      'If the load closes early, SDG&E would keep the security that is left.',
    ],
    asks: 'Whether SDG&E’s process and security terms are just and reasonable.',
  },
  'ER27-534': {
    what: 'DesertLink’s rules for large loads. It owns the 500 kV Harry Allen to Eldorado line and serves no retail customers.',
    points: [
      'A new application and study process, with an interim interruptible option.',
      'A minimum yearly payment for 20 years on each upgrade, backed by security and a termination fee.',
      'Payments would be credited to other transmission customers through a balancing account.',
    ],
    asks: 'Whether the process and cost recovery agreement are just and reasonable.',
  },
  'ER27-528': {
    what: 'LS Power Grid California’s rules for large loads. Its filing nearly matches DesertLink’s, and it also owns transmission but serves no retail customers.',
    points: [
      'A new application and study process, with an interim interruptible option.',
      'A minimum yearly payment for 20 years on each upgrade, backed by security and a termination fee.',
      'Payments would be credited to other transmission customers through a balancing account.',
    ],
    asks: 'Whether the process and cost recovery agreement are just and reasonable.',
  },
  'EL26-71': {
    what: 'FERC’s own case against California’s rules. On June 18, 2026 it said they appear unfair because they lack clear terms for large and co-located loads. It named the grid operator and every transmission owner, since the owners run load connections there.',
    points: [
      'FERC wanted a clear study process, public upgrade costs, a cost recovery agreement and flexible service.',
      'The answers are separate filings from CAISO, PG&E, Edison, SDG&E and the smaller owners.',
      'On December 1, 2026 FERC let Valley Electric Association out of the case.',
    ],
    asks: 'Whether those filings settle its concerns, so that this case can close.',
  },
  // ---------- ISO-NE ----------
  'ER27-484': {
    what: 'New England’s full answer in one filing, from the grid operator and its transmission owners: a definition, a study process, three new services and a cost recovery agreement.',
    points: [
      'It covers commercial and industrial sites of 50 MW or more above 60 kV, with exclusions such as hospitals, batteries and railroads.',
      'The services are Firm, Interim and Non-Firm Contract Demand.',
      'Non-firm loads would be turned down when the local power price passes $250 per MWh.',
      'The new services would start June 1, 2028, and loads already running or well under construction are largely spared.',
    ],
    asks: 'Whether the package is just and reasonable and settles FERC’s own case, EL26-72.',
  },
  'EL26-72': {
    what: 'FERC’s own case against New England’s rules. On June 18, 2026 it said they appear unfair because they lack clear terms for large and co-located loads.',
    points: [
      'FERC wanted a clear study process, public upgrade costs and a cost recovery agreement.',
      'It also wanted service options for flexible loads, and rules for co-location and nearby generators.',
      'The answer is a single joint filing, ER27-484.',
    ],
    asks: 'Whether that filing settles its concerns, so that this case can close.',
  },
  // ---------- national ----------
  'RD27-3': {
    what: 'The first national reliability standards written for data centers and other computing loads. NERC, which writes the grid’s mandatory rules, sent them to FERC for approval.',
    points: [
      'CLO-001 covers connection rules, studies and models.',
      'CLO-002 covers live data and following grid operators’ instructions.',
      'CLO-003 covers protection equipment and recording what happens in a disturbance.',
      'They would start the quarter after FERC approves them, with deadlines phased in. Ride-through limits are a separate project.',
    ],
    asks: 'Whether to make the standards mandatory.',
  },
  'RR27-1': {
    what: 'Decides which computing sites have to follow NERC’s standards. It would bring large electricity customers under those rules for the first time.',
    points: [
      'It creates two new roles, Computational Load Owner and Computational Load Operator.',
      'It covers computing sites with 50 MW or more connected at 100 kV or higher.',
      'NERC says that takes in about 86% of the computing load expected by the end of 2027.',
    ],
    asks: 'Whether to approve the new roles and size limits. The standards themselves are in RD27-3.',
  },
  'RM26-4': {
    what: 'The national rulemaking that started it all. In October 2025 the Secretary of Energy told FERC to consider standard rules for connecting large loads to the transmission system.',
    points: [
      'FERC reviewed more than 3,500 pages of comments.',
      'In April 2026 it said it would act by the end of June.',
      'On June 18, 2026 it issued separate orders to six grid operators.',
    ],
    asks: 'Whether to go further with one rule for the whole country.',
  },
}
