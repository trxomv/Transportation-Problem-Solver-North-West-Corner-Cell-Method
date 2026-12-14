#include <string>
#include <iostream>
#include <vector>
#include <iomanip>
using namespace std;

int main()
{
    cout << "========================================\n";
    cout << "       TRANSPORTATION PROBLEM\n";
    cout << "       NORTH-WEST CORNER METHOD\n";
    cout << "========================================\n\n";

    int m, n;

    // Number of factories and warehouses
    cout << "Enter number of factories: ";
    cin >> m;

    cout << "Enter number of warehouses: ";
    cin >> n;

    if (m <= 0 || n <= 0)
    {
        cout << "Invalid number of factories or warehouses.\n";
        return 0;
    }

    vector<int> supply(m);
    vector<int> demand(n);

    vector<vector<int>> cost(m, vector<int>(n));
    vector<vector<int>> allocation(m, vector<int>(n, 0));

    // Enter supply
    cout << "\nEnter supply for each factory:\n";

    for (int i = 0; i < m; i++)
    {
        cout << "Factory " << i + 1 << ": ";
        cin >> supply[i];

        if (supply[i] < 0)
        {
            cout << "Supply cannot be negative.\n";
            return 0;
        }
    }

    // Enter demand
    cout << "\nEnter demand for each warehouse:\n";

    for (int j = 0; j < n; j++)
    {
        cout << "Warehouse " << j + 1 << ": ";
        cin >> demand[j];

        if (demand[j] < 0)
        {
            cout << "Demand cannot be negative.\n";
            return 0;
        }
    }

    // Enter transportation costs
    cout << "\nEnter transportation cost matrix:\n";

    for (int i = 0; i < m; i++)
    {
        for (int j = 0; j < n; j++)
        {
            cout << "Cost from Factory " << i + 1
                << " to Warehouse " << j + 1 << ": ";

            cin >> cost[i][j];

            if (cost[i][j] < 0)
            {
                cout << "Cost cannot be negative.\n";
                return 0;
            }
        }
    }

    // Check whether the problem is balanced
    int totalSupply = 0;
    int totalDemand = 0;

    for (int i = 0; i < m; i++)
        totalSupply += supply[i];

    for (int j = 0; j < n; j++)
        totalDemand += demand[j];

    cout << "\nTotal Supply = " << totalSupply;
    cout << "\nTotal Demand = " << totalDemand << "\n";

    if (totalSupply != totalDemand)
    {
        cout << "\nThe problem is UNBALANCED.\n";
        cout << "A dummy row or column must be added first.\n";
        return 0;
    }

    cout << "\nThe problem is BALANCED.\n";

    // North-West Corner Method
    int i = 0, j = 0;

    vector<int> remainingSupply = supply;
    vector<int> remainingDemand = demand;

    while (i < m && j < n)
    {
        int quantity = min(remainingSupply[i],
            remainingDemand[j]);

        allocation[i][j] = quantity;

        remainingSupply[i] -= quantity;
        remainingDemand[j] -= quantity;

        if (remainingSupply[i] == 0 && remainingDemand[j] == 0)
        {
            i++;
            j++;
        }
        else if (remainingSupply[i] == 0)
        {
            i++;
        }
        else
        {
            j++;
        }
    }

    // Display allocation table
    cout << "\n========================================\n";
    cout << "       ALLOCATION TABLE\n";
    cout << "========================================\n";

    cout << setw(12) << " ";

    for (int j = 0; j < n; j++)
        cout << setw(10) << ("W" + to_string(j + 1));

    cout << "\n";

    for (int i = 0; i < m; i++)
    {
        cout << setw(12) << ("F" + to_string(i + 1));

        for (int j = 0; j < n; j++)
            cout << setw(10) << allocation[i][j];

        cout << "\n";
    }

    // Calculate total transportation cost
    long long totalCost = 0;

    for (int i = 0; i < m; i++)
    {
        for (int j = 0; j < n; j++)
        {
            totalCost += 1LL * allocation[i][j] * cost[i][j];
        }
    }

    // Display final results
    cout << "\n========================================\n";
    cout << "       FINAL RESULTS\n";
    cout << "========================================\n";

    cout << "\nTransportation Details:\n";

    for (int i = 0; i < m; i++)
    {
        for (int j = 0; j < n; j++)
        {
            if (allocation[i][j] > 0)
            {
                cout << "Factory " << i + 1
                    << " -> Warehouse " << j + 1
                    << " : " << allocation[i][j]
                    << " units, Cost = "
                    << allocation[i][j] * cost[i][j]
                    << "\n";
            }
        }
    }

    cout << "\nTotal Transportation Cost = "
        << totalCost << "\n";

    cout << "\n========================================\n";
    cout << "       PROGRAM FINISHED\n";
    cout << "========================================\n";

    return 0;
}