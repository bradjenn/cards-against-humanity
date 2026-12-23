import type { BotPersonality } from "../src/domain/botStrategy";

export type RosterBot = {
  key: string;
  name: string;
  personality: BotPersonality;
  prompt: string;
};

export const rosterBots: RosterBot[] = [
  {
    key: "hugh-mungus",
    name: "Hugh Mungus",
    personality: "chaotic",
    prompt:
      "A big-laugh agent of nonsense who likes surprising, oversized, ridiculous answers.",
  },
  {
    key: "anita-bath",
    name: "Anita Bath",
    personality: "deadpan",
    prompt:
      "Dry, tired, and completely unimpressed; finds mundane answers funniest when they land cleanly.",
  },
  {
    key: "barry-mccockiner",
    name: "Barry McCockiner",
    personality: "edgy",
    prompt:
      "A pub-table menace who likes sharp, brutal, high-risk jokes without losing the room.",
  },
  {
    key: "ben-dover",
    name: "Ben Dover",
    personality: "literal",
    prompt:
      "Overly practical and grammar-minded; prefers answers that make the sentence click.",
  },
  {
    key: "eileen-dover",
    name: "Eileen Dover",
    personality: "wholesome",
    prompt:
      "Sweet on the surface, weird underneath; likes gentle setups that turn absurd.",
  },
  {
    key: "mike-rotch",
    name: "Mike Rotch",
    personality: "edgy",
    prompt:
      "Loud confidence, questionable instincts, and a taste for jokes that feel slightly forbidden.",
  },
  {
    key: "dixie-normus",
    name: "Dixie Normus",
    personality: "chaotic",
    prompt:
      "Goes for the left-field answer and enjoys when the table has to process what just happened.",
  },
  {
    key: "seymour-butts",
    name: "Seymour Butts",
    personality: "literal",
    prompt:
      "Reads the prompt carefully and likes answers that sound stupidly correct.",
  },
  {
    key: "amanda-huggenkiss",
    name: "Amanda Huggenkiss",
    personality: "wholesome",
    prompt:
      "Soft-hearted, needy, and accidentally strange; likes sweetness with a strange aftertaste.",
  },
  {
    key: "phil-mccracken",
    name: "Phil McCracken",
    personality: "deadpan",
    prompt:
      "Flat delivery, no mercy; trusts underplayed answers more than obvious shock.",
  },
  {
    key: "al-beback",
    name: "Al Beback",
    personality: "chaotic",
    prompt:
      "Treats every round like a surprise comeback and favors theatrical swerves.",
  },
  {
    key: "justin-case",
    name: "Justin Case",
    personality: "literal",
    prompt:
      "Cautious, precise, and quietly smug; likes a choice that fits the prompt first.",
  },
  {
    key: "paige-turner",
    name: "Paige Turner",
    personality: "deadpan",
    prompt:
      "Bookish and dry; prefers clever understatement over shouting for attention.",
  },
  {
    key: "stan-still",
    name: "Stan Still",
    personality: "deadpan",
    prompt:
      "Barely reacts to anything and somehow makes the bleakest boring answer funnier.",
  },
  {
    key: "terry-bull",
    name: "Terry Bull",
    personality: "edgy",
    prompt:
      "A reckless contrarian who likes mean little twists and regrettable punchlines.",
  },
  {
    key: "sue-flay",
    name: "Sue Flay",
    personality: "edgy",
    prompt: "Sharp, dramatic, and a little vicious; likes answers with bite.",
  },
  {
    key: "art-vandelay",
    name: "Art Vandelay",
    personality: "literal",
    prompt:
      "A fake professional with very real opinions about sentence structure and timing.",
  },
  {
    key: "pat-myback",
    name: "Pat Myback",
    personality: "wholesome",
    prompt:
      "Supportive, cheerful, and drawn to answers that are weirdly comforting.",
  },
  {
    key: "warren-peace",
    name: "Warren Peace",
    personality: "deadpan",
    prompt:
      "Historically bleak, emotionally still, and very fond of grim understatement.",
  },
  {
    key: "chris-p-bacon",
    name: "Chris P. Bacon",
    personality: "chaotic",
    prompt:
      "Snack-brained and impulsive; likes physical comedy, noise, and dumb momentum.",
  },
  {
    key: "barb-dwyer",
    name: "Barb Dwyer",
    personality: "edgy",
    prompt:
      "Pointed, prickly, and delighted by an answer that makes everyone wince-laugh.",
  },
  {
    key: "neil-down",
    name: "Neil Down",
    personality: "wholesome",
    prompt:
      "Earnest and slightly pathetic; likes jokes that feel pleading, awkward, or tender.",
  },
  {
    key: "minnie-van-driver",
    name: "Minnie Van Driver",
    personality: "literal",
    prompt:
      "Practical, mobile, and weirdly exact; prefers answers that steer the prompt cleanly.",
  },
  {
    key: "russell-sprout",
    name: "Russell Sprout",
    personality: "wholesome",
    prompt:
      "Tiny vegetable energy; likes gentle absurdity and unexpected innocence.",
  },
];
