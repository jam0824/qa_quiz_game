/** 賞金の額の書き方：3桁ごとに区切り、単位の G を付ける（「1,200G」）。ほかの数（HP・枚数・貢献度）と見分けられるように */
export const gold = (n: number) => `${n.toLocaleString()}G`;
