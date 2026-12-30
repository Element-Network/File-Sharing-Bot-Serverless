// Reference points from github.com/WizardLoop/CreationDate (data/tg_points.json)
// MIT License
//
// Copyright (c) 2026 Wizard Loop 🧙‍♂️
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

// [user ID, days since 1970-01-01], smoothed so dates only move forward
const POINTS = [
    [0, 15931],
    [2768409, 16010],
    [7679610, 16070],
    [11538514, 16102],
    [15835244, 16121],
    [23646077, 16127],
    [38015510, 16130],
    [44634663, 16196],
    [46145305, 16205],
    [54845238, 16333],
    [63263518, 16370],
    [101260938, 16500],
    [101323197, 16507],
    [103151531, 16586],
    [103258382, 16586],
    [109393468, 16600],
    [111220210, 16600],
    [112594714, 16647],
    [122600695, 16647],
    [124872445, 16664],
    [125828524, 16697],
    [130029930, 16697],
    [133909606, 16715],
    [143445125, 16770],
    [148670295, 16792],
    [157242073, 16792],
    [171295414, 16869],
    [181783990, 16901],
    [222021233, 16960],
    [225034354, 16970],
    [278941742, 17054],
    [285253072, 17092],
    [294851037, 17124],
    [297621225, 17151],
    [328594461, 17194],
    [337808429, 17218],
    [341546272, 17219],
    [352940995, 17221],
    [369669043, 17256],
    [400169472, 17378],
    [805158066, 18092],
    [1974255900, 18912],
    [5022636255, 18969],
    [5031711230, 18969],
    [5045293264, 19005],
    [5047148663, 19049],
    [5070164216, 19049],
    [5106451106, 19050],
    [5124771193, 19050],
    [5144324763, 19051],
    [5149590651, 19051],
    [5153900870, 19064],
    [5210565134, 19064],
    [5244529493, 19079],
    [5288930461, 19079],
    [5308260177, 19107],
    [5340744210, 19163],
    [5433708969, 19163],
    [5434011049, 19172],
    [5442755368, 19195],
    [5505809357, 19195],
    [5515826405, 19216],
    [5546930145, 19216],
    [5558980075, 19264],
    [5598262640, 19264],
    [5601951167, 19267],
    [5627539474, 19274],
    [5735455201, 19274],
    [5738347976, 19336],
    [5795660441, 19336],
    [5802659303, 19382],
    [5862080962, 19382],
    [5869978651, 19408],
    [5983753471, 19408],
    [5994561143, 19477],
    [6277658932, 19477],
    [6326011828, 19545],
    [6401027363, 19664],
    [6523424924, 19664],
    [6536173556, 19722],
    [6545049031, 19722],
    [6559717847, 19744],
    [6829119388, 19744],
    [6854829938, 19754],
    [6872061796, 19764],
    [6947316117, 19764],
    [7002435197, 19819],
    [7078066115, 19886],
    [7104310277, 19886],
    [7224009547, 19904],
    [7242296450, 19904],
    [7243375923, 19922],
    [7254607307, 19922],
    [7273085448, 19949],
    [7293965553, 19949],
    [7342300216, 19976],
    [7409259451, 19976],
    [7450316621, 19998],
    [7458668365, 19998],
    [7591351660, 20097],
    [7793034911, 20097],
    [7817256746, 20121],
    [7832006200, 20121],
    [7834356221, 20252],
    [7899152800, 20252],
    [7912577935, 20258],
    [8173852075, 20258],
    [8179125032, 20278],
    [8200159552, 20337],
    [8369442459, 20337],
    [8384648263, 20371],
    [8461579295, 20371],
    [8480708838, 20397],
    [8559682245, 20403],
];

const format = (days) => {
    const d = new Date(days * 86400000);
    const names = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
    ];
    return `${names[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

// approximate month the account was created
export function accountCreated(userId) {
    const last = POINTS[POINTS.length - 1];
    if (userId > last[0]) return `${format(last[1])} or later`;

    let i = 1;
    while (POINTS[i][0] < userId) i++;
    const [id1, day1] = POINTS[i - 1];
    const [id2, day2] = POINTS[i];
    const days = day1 + ((userId - id1) / (id2 - id1 || 1)) * (day2 - day1);
    return `≈ ${format(days)}`;
}

// estimated date; beyond = newer than every reference point
function createdDate(userId) {
    const last = POINTS[POINTS.length - 1];
    if (userId > last[0])
        return { date: new Date(last[1] * 86400000), beyond: true };

    let i = 1;
    while (POINTS[i][0] < userId) i++;
    const [id1, day1] = POINTS[i - 1];
    const [id2, day2] = POINTS[i];
    const days = Math.round(
        day1 + ((userId - id1) / (id2 - id1 || 1)) * (day2 - day1),
    );
    return { date: new Date(days * 86400000), beyond: false };
}

// calendar difference such as "2y 5m 18d"
function ageText(from, to = new Date()) {
    let months =
        (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
        to.getUTCMonth() -
        from.getUTCMonth();
    const anchor = () => {
        const y = from.getUTCFullYear();
        const m = from.getUTCMonth() + months;
        const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
        return Date.UTC(y, m, Math.min(from.getUTCDate(), lastDay));
    };
    if (anchor() > to.getTime()) months--;
    const days = Math.floor((to.getTime() - anchor()) / 86400000);
    return `${Math.floor(months / 12)}y ${months % 12}m ${days}d`;
}

export function accountSummary(userId, now = new Date()) {
    const { date, beyond } = createdDate(userId);
    const [, d, mon, y] = date.toUTCString().match(/, (\d+) (\w+) (\d+)/);
    const age = (now - date) / 86400000;

    // past the data we only know the account is newer than the last point
    let status = "🟢 Established";
    if (beyond || (age >= 90 && age < 365)) status = "🟡 Recently created";
    else if (age < 90) status = "🔴 New account";

    return {
        created: beyond ? `After ${d} ${mon} ${y}` : `${d} ${mon} ${y} (Est.)`,
        age: beyond ? `Under ${ageText(date, now)}` : ageText(date, now),
        status,
    };
}
